// Phase 2: GHL bookings + linking visitors (sc_vid) to GHL contacts. Rules in code, no AI.
//  1. cid          the visitor loaded the booking confirmation page, whose URL carries ?cid={{contact.id}}. Exact.
//  2. click_id     the contact's GHL landing URL has the same fbclid/gclid as one of our touches. Exact.
//  3. confirm_time no exact link: exactly one unlinked visitor hit a confirmation page within
//                  2 min before / 15 min after the booking. Probable; shown separately.

const GHL = "https://services.leadconnectorhq.com";
const CLICK_PARAMS = ["fbclid", "gclid", "gbraid", "wbraid"];
const CONFIRM_PATHS = ["/confirmation-page", "/thank-you"];
const MAX_CONTACTS_PER_RUN = 25; // Workers subrequest budget

async function ghl(env, path, version) {
  const r = await fetch(GHL + path, {
    headers: { Authorization: `Bearer ${env.GHL_TOKEN}`, Accept: "application/json", Version: version, "User-Agent": "attribution-dash/1.0" },
  });
  if (!r.ok) throw new Error(`GHL ${r.status} on ${path.split("?")[0]}`);
  return r.json();
}

/** Click ids found in GHL attribution landing URLs. */
export function clickIds(...attrs) {
  const out = new Set();
  for (const a of attrs) {
    if (!a?.url) continue;
    let u;
    try { u = new URL(a.url); } catch { continue; }
    for (const p of CLICK_PARAMS) { const v = u.searchParams.get(p); if (v) out.add(v); }
    for (const k of ["fbclid", "gclid"]) if (a[k]) out.add(a[k]);
  }
  return [...out];
}

/** Keep only non-personal attribution fields (GHL URLs can carry name/email/phone). */
export function slimAttr(a) {
  if (!a) return null;
  let path = null;
  try { path = new URL(a.url).pathname; } catch {}
  let referrer = null;
  try { referrer = new URL(a.referrer).hostname; } catch {}
  return {
    session_source: a.sessionSource ?? null, source: a.utmSource ?? null, medium: a.utmMedium ?? null,
    campaign: a.campaign ?? a.utmCampaign ?? null, content: a.utmContent ?? null, term: a.utmTerm ?? null,
    medium_raw: a.medium ?? null, path, referrer,
  };
}

async function sha256(s) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** Pick a probable visitor: exactly one candidate vid, else none. Pure, for tests. */
export function pickConfirmTime(candidates, alreadyLinkedVids) {
  const vids = [...new Set(candidates.map((c) => c.vid))].filter((v) => !alreadyLinkedVids.has(v));
  return vids.length === 1 ? vids[0] : null;
}

async function link(env, vid, contactId, method, now) {
  await env.DB.prepare("INSERT OR IGNORE INTO identities (vid, contact_id, method, linked_at) VALUES (?,?,?,?)")
    .bind(vid, contactId, method, now).run();
}

export async function run(env, now = Date.now()) {
  const summary = { cid_links: 0, new_bookings: 0, updated: 0, click_links: 0, time_links: 0, skipped_contacts: 0 };
  const since = Date.parse(env.HISTORY_START);

  // 1. Exact links from the confirmation page.
  const cidRes = await env.DB.prepare(
    `INSERT OR IGNORE INTO identities (vid, contact_id, method, linked_at)
     SELECT DISTINCT vid, cid, 'cid', ?1 FROM touches WHERE env='live' AND cid IS NOT NULL`
  ).bind(now).run();
  summary.cid_links = cidRes.meta?.changes ?? 0;

  // 2. Bookings created since tracking started. Events are listed by call time, so look ahead 90 days.
  const cals = (await ghl(env, `/calendars/?locationId=${env.GHL_LOCATION_ID}`, "2021-04-15")).calendars ?? [];
  const known = new Map(
    (await env.DB.prepare("SELECT appt_id, status FROM bookings").all()).results.map((r) => [r.appt_id, r.status])
  );
  const fresh = [];
  for (const c of cals) {
    const d = await ghl(env,
      `/calendars/events?locationId=${env.GHL_LOCATION_ID}&calendarId=${c.id}&startTime=${since}&endTime=${now + 90 * 86400000}`,
      "2021-04-15");
    for (const e of d.events ?? []) {
      const bookedAt = Date.parse(e.dateAdded);
      if (!(bookedAt >= since) || !e.contactId) continue;
      const status = e.appointmentStatus ?? null;
      if (known.has(e.id)) {
        if (known.get(e.id) !== status) {
          await env.DB.prepare("UPDATE bookings SET status=?, start_at=?, updated_at=? WHERE appt_id=?")
            .bind(status, Date.parse(e.startTime) || null, now, e.id).run();
          summary.updated++;
        }
        continue;
      }
      fresh.push({ e, calendar: c.name, bookedAt, status });
    }
  }

  for (const [i, { e, calendar, bookedAt, status }] of fresh.entries()) {
    if (i >= MAX_CONTACTS_PER_RUN) { summary.skipped_contacts++; continue; } // next run picks them up
    const ct = (await ghl(env, `/contacts/${e.contactId}`, "2021-07-28")).contact ?? {};
    const ids = clickIds(ct.attributionSource, ct.lastAttributionSource);
    const email = (ct.email ?? "").trim().toLowerCase();
    await env.DB.prepare(
      `INSERT OR IGNORE INTO bookings (appt_id, contact_id, calendar, booked_at, start_at, status, email_hash, ghl_first, ghl_last, click_ids, updated_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?)`
    ).bind(e.id, e.contactId, calendar, bookedAt, Date.parse(e.startTime) || null, status,
      email ? await sha256(email) : null,
      JSON.stringify(slimAttr(ct.attributionSource)), JSON.stringify(slimAttr(ct.lastAttributionSource)),
      JSON.stringify(ids), now).run();
    summary.new_bookings++;
  }

  // 3. Exact links by ad click id, for every booking (touches can arrive after the booking row).
  const rows = (await env.DB.prepare(
    "SELECT b.contact_id, b.click_ids, b.booked_at FROM bookings b WHERE b.click_ids != '[]'"
  ).all()).results;
  for (const b of rows) {
    const ids = JSON.parse(b.click_ids);
    const ph = ids.map(() => "?").join(",");
    const hits = (await env.DB.prepare(
      `SELECT DISTINCT vid FROM touches WHERE env='live' AND (fbclid IN (${ph}) OR gclid IN (${ph}) OR gbraid IN (${ph}) OR wbraid IN (${ph}))`
    ).bind(...ids, ...ids, ...ids, ...ids).all()).results;
    for (const h of hits) {
      const r = await env.DB.prepare("INSERT OR IGNORE INTO identities (vid, contact_id, method, linked_at) VALUES (?,?,?,?)")
        .bind(h.vid, b.contact_id, "click_id", now).run();
      summary.click_links += r.meta?.changes ?? 0;
    }
  }

  // 4. Probable links by confirmation-page timing, only for bookings with no link at all.
  const unlinked = (await env.DB.prepare(
    `SELECT b.contact_id, b.booked_at FROM bookings b
     WHERE NOT EXISTS (SELECT 1 FROM identities i WHERE i.contact_id = b.contact_id) AND b.booked_at > ?`
  ).bind(now - 2 * 86400000).all()).results;
  if (unlinked.length) {
    const linkedVids = new Set((await env.DB.prepare("SELECT vid FROM identities").all()).results.map((r) => r.vid));
    for (const b of unlinked) {
      const cands = (await env.DB.prepare(
        `SELECT vid FROM touches WHERE env='live' AND path IN (${CONFIRM_PATHS.map(() => "?").join(",")}) AND ts BETWEEN ? AND ?`
      ).bind(...CONFIRM_PATHS, b.booked_at - 2 * 60000, b.booked_at + 15 * 60000).all()).results;
      const vid = pickConfirmTime(cands, linkedVids);
      if (vid) { await link(env, vid, b.contact_id, "confirm_time", now); linkedVids.add(vid); summary.time_links++; }
    }
  }

  // 5. Call outcome: latest Sales-pipeline deal stage per booked contact (calls up to 45 days old,
  //    re-checked every 6 h, a few per run to stay inside the subrequest budget).
  const due = (await env.DB.prepare(
    `SELECT DISTINCT contact_id FROM bookings
     WHERE booked_at > ?1 AND (stage_checked_at IS NULL OR stage_checked_at < ?2)
     ORDER BY stage_checked_at IS NOT NULL, stage_checked_at LIMIT 12`
  ).bind(now - 45 * 86400000, now - 6 * 3600000).all()).results;
  if (due.length) {
    const pipes = (await ghl(env, `/opportunities/pipelines?locationId=${env.GHL_LOCATION_ID}`, "2021-07-28")).pipelines ?? [];
    const pipe = pipes.find((p) => p.name === env.SALES_PIPELINE);
    if (pipe) {
      const stageName = new Map(pipe.stages.map((s) => [s.id, s.name]));
      for (const { contact_id } of due) {
        const d = await ghl(env,
          `/opportunities/search?location_id=${env.GHL_LOCATION_ID}&pipeline_id=${pipe.id}&contact_id=${contact_id}&limit=20`,
          "2021-07-28");
        const opps = (d.opportunities ?? []).sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
        const stage = opps.length ? stageName.get(opps[0].pipelineStageId) ?? null : null;
        await env.DB.prepare("UPDATE bookings SET stage=?, stage_checked_at=? WHERE contact_id=?").bind(stage, now, contact_id).run();
        summary.stages = (summary.stages ?? 0) + 1;
      }
    }
  }

  await env.DB.prepare("INSERT INTO runs (ts, ok, summary) VALUES (?,?,?)").bind(now, 1, JSON.stringify(summary)).run();
  return summary;
}
