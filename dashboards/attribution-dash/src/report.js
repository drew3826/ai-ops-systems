// Phase 3 report: bookings in a date range → their touches → first / last / any-touch channels,
// with call outcomes (GHL Sales stage) and buyers (funnel-dash Whop buyers, joined by email hash).
// All maths in code. Pure helpers are exported for tests.
import { channelOf } from "./channel.js";

export const OUTCOME = {
  pending: ["Demo Booked"],
  noShow: ["No Show", "Cancelled", "Reschedule"],
  closed: ["DFY Closed", "UGC-Only Closed"],
};
const METHOD_RANK = { cid: 3, click_id: 2, confirm_time: 1 };

export function outcome(stage) {
  if (!stage || OUTCOME.pending.includes(stage)) return { showed: false, closed: false };
  if (OUTCOME.noShow.includes(stage)) return { showed: false, closed: false };
  return { showed: true, closed: OUTCOME.closed.includes(stage) };
}

/** Channel from GHL's own attribution, for bookings we couldn't link to a visitor. */
export function ghlChannel(attr, clickIds) {
  if (!attr) return null;
  const src = (attr.source || "").toLowerCase();
  const t = { utm_source: src || null, utm_medium: (attr.medium || "").toLowerCase() || null, referrer_host: attr.referrer };
  if (src.includes("google") && clickIds?.length) t.gclid = "ghl";
  const [ch, cs] = channelOf(t);
  return ch === "direct" && !attr.source && !attr.referrer && !attr.session_source ? null : { channel: ch, source: cs };
}

/**
 * One booking's path. `touches` = this contact's linked visitors' touches, any order.
 * Marketing touches = not internal, at or before the booking.
 */
export function journey(booking, touches, methods) {
  const mk = touches.filter((t) => t.ts <= booking.booked_at + 60000 && t.channel !== "internal").sort((a, b) => a.ts - b.ts);
  const method = methods.sort((a, b) => (METHOD_RANK[b] ?? 0) - (METHOD_RANK[a] ?? 0))[0] ?? null;
  if (mk.length) {
    const first = mk[0], last = mk[mk.length - 1];
    const seen = new Map();
    for (const t of mk) seen.set(t.channel, t.channel_source);
    return {
      method, basis: "tracked", touches: mk,
      first: { channel: first.channel, source: first.channel_source },
      last: { channel: last.channel, source: last.channel_source },
      any: [...seen].map(([channel, source]) => ({ channel, source })),
      days: (booking.booked_at - first.ts) / 86400000,
    };
  }
  const ids = JSON.parse(booking.click_ids || "[]");
  const f = ghlChannel(JSON.parse(booking.ghl_first || "null"), ids);
  const l = ghlChannel(JSON.parse(booking.ghl_last || "null"), ids) ?? f;
  if (f || l) {
    const any = [f, l].filter(Boolean).filter((x, i, a) => a.findIndex((y) => y.channel === x.channel) === i);
    return { method, basis: "ghl", touches: [], first: f ?? l, last: l, any, days: null };
  }
  return { method, basis: "none", touches: [], first: null, last: null, any: [], days: null };
}

async function sha256(s) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function inChunks(db, sqlFor, values, size = 80) {
  const out = [];
  for (let i = 0; i < values.length; i += size) {
    const part = values.slice(i, i + size);
    out.push(...(await db.prepare(sqlFor(part.map(() => "?").join(","))).bind(...part).all()).results);
  }
  return out;
}

/** Buyer email hashes (new funnel buyers) → first paid day. Empty if the funnel-dash DB isn't bound. */
async function buyerHashes(env) {
  if (!env.FUNNEL) return new Map();
  const rows = (await env.FUNNEL.prepare(
    "SELECT email, first_paid_day FROM whop_buyers WHERE email IS NOT NULL AND email != '' AND COALESCE(bucket,'funnel') = 'funnel'"
  ).all()).results;
  const m = new Map();
  for (const r of rows) m.set(await sha256(r.email.trim().toLowerCase()), r.first_paid_day);
  return m;
}

/** Everything the pages need for [from, to) in unix ms. */
export async function loadReport(env, from, to) {
  // One row per contact: their first non-cancelled booking in range.
  const all = (await env.DB.prepare(
    `SELECT * FROM bookings WHERE booked_at >= ? AND booked_at < ? AND COALESCE(status,'') != 'cancelled' ORDER BY booked_at`
  ).bind(from, to).all()).results;
  const byContact = new Map();
  for (const b of all) if (!byContact.has(b.contact_id)) byContact.set(b.contact_id, b);
  const bookings = [...byContact.values()];
  const contacts = bookings.map((b) => b.contact_id);

  const ids = contacts.length
    ? await inChunks(env.DB, (ph) => `SELECT vid, contact_id, method FROM identities WHERE contact_id IN (${ph})`, contacts)
    : [];
  const vids = [...new Set(ids.map((i) => i.vid))];
  const touches = vids.length
    ? await inChunks(env.DB, (ph) => `SELECT vid, ts, path, channel, channel_source, utm_campaign, utm_content, referrer_host, device FROM touches WHERE env='live' AND vid IN (${ph})`, vids)
    : [];
  const buyers = await buyerHashes(env);

  const rows = bookings.map((b) => {
    const mine = ids.filter((i) => i.contact_id === b.contact_id);
    const vset = new Set(mine.map((i) => i.vid));
    const j = journey(b, touches.filter((t) => vset.has(t.vid)), mine.map((i) => i.method));
    const bookedDay = new Date(b.booked_at - 86400000).toISOString().slice(0, 10);
    const paid = b.email_hash ? buyers.get(b.email_hash) : undefined;
    return { ...b, ...j, ...outcome(b.stage), bought: !!(paid && paid >= bookedDay), paid_day: paid ?? null };
  });

  // New visitors in range by the channel that first brought them.
  const visitors = (await env.DB.prepare(
    `SELECT channel, count(DISTINCT vid) n FROM touches WHERE env='live' AND new_visitor=1 AND ts >= ? AND ts < ? GROUP BY channel`
  ).bind(from, to).all()).results;

  return { rows, visitors };
}

/** Rows per channel for one view: first | last | any. */
export function byChannel(rows, visitors, view) {
  const m = new Map();
  const get = (ch) => {
    if (!m.has(ch)) m.set(ch, { channel: ch, visitors: 0, booked: 0, tracked: 0, showed: 0, closed: 0, bought: 0, sources: new Map() });
    return m.get(ch);
  };
  for (const v of visitors) if (v.channel !== "internal") get(v.channel).visitors += v.n;
  for (const r of rows) {
    const picks = view === "any" ? r.any : view === "first" ? [r.first] : [r.last];
    const list = picks.filter(Boolean);
    if (!list.length) list.push({ channel: "unknown", source: null });
    for (const p of list) {
      const c = get(p.channel);
      c.booked++; if (r.basis === "tracked") c.tracked++;
      if (r.showed) c.showed++; if (r.closed) c.closed++; if (r.bought) c.bought++;
      if (p.source) c.sources.set(p.source, (c.sources.get(p.source) ?? 0) + 1);
    }
  }
  return [...m.values()].sort((a, b) => b.booked - a.booked || b.visitors - a.visitors);
}

export async function loadHealth(env, from, to) {
  const q = (sql, ...b) => env.DB.prepare(sql).bind(...b).all().then((r) => r.results);
  const [runs, methods, cals, daily, last] = await Promise.all([
    q("SELECT ts, ok, summary FROM runs ORDER BY id DESC LIMIT 8"),
    q(`SELECT COALESCE((SELECT i.method FROM identities i WHERE i.contact_id=b.contact_id
         ORDER BY CASE i.method WHEN 'cid' THEN 3 WHEN 'click_id' THEN 2 ELSE 1 END DESC LIMIT 1),'not linked') method,
         count(*) n FROM bookings b WHERE booked_at>=? AND booked_at<? AND COALESCE(status,'')!='cancelled' GROUP BY 1`, from, to),
    q(`SELECT calendar, count(*) n, sum(EXISTS(SELECT 1 FROM identities i WHERE i.contact_id=b.contact_id)) linked
         FROM bookings b WHERE booked_at>=? AND booked_at<? AND COALESCE(status,'')!='cancelled' GROUP BY 1 ORDER BY n DESC`, from, to),
    q(`SELECT date(ts/1000,'unixepoch','-6 hours') d, count(*) views, count(DISTINCT vid) visitors
         FROM touches WHERE env='live' AND ts > ? GROUP BY 1 ORDER BY 1 DESC`, Date.now() - 14 * 86400000),
    q("SELECT max(ts) t FROM touches WHERE env='live'"),
  ]);
  return { runs, methods, cals, daily, lastTouch: last[0]?.t ?? null };
}
