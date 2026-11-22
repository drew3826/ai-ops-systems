// attribution-dash Worker. Phase 1: POST /ingest from the site Workers (service binding only, not public).
import { channelOf } from "./channel.js";
import { run } from "./identity.js";
import { accessEmail } from "./auth.js";
import { loadReport, loadHealth } from "./report.js";
import { overviewPage, peoplePage, healthPage, deniedPage } from "./pages.js";

// Date range from ?range=all|7d|30d|month or ?from=YYYY-MM-DD&to=YYYY-MM-DD (US Central days, to inclusive).
const CT = 6 * 3600000; // US Central offset (CST); good enough for day boundaries
export function parseRange(url, historyStart, now = Date.now()) {
  const dayStart = (d) => Date.parse(`${d}T00:00:00Z`) + CT;
  const fmt = (ms) => new Date(ms - CT).toISOString().slice(0, 10);
  const today = fmt(now);
  let key = url.searchParams.get("range") || "all", from, to = now + 60000, label;
  const f = url.searchParams.get("from"), t = url.searchParams.get("to");
  if (f && /^\d{4}-\d{2}-\d{2}$/.test(f)) {
    key = "custom"; from = dayStart(f);
    if (t && /^\d{4}-\d{2}-\d{2}$/.test(t)) to = dayStart(t) + 86400000;
    label = `${f} to ${t || today}`;
  } else if (key === "7d" || key === "30d") {
    from = dayStart(today) - (parseInt(key) - 1) * 86400000; label = `Last ${parseInt(key)} days`;
  } else if (key === "month") {
    from = dayStart(today.slice(0, 8) + "01"); label = "This month";
  } else { key = "all"; from = historyStart; label = "All time"; }
  from = Math.max(from, historyStart);
  const qs = key === "custom" ? `from=${f}${t ? `&to=${t}` : ""}` : `range=${key}`;
  return { key, from, to, label, qs, fromDay: fmt(from), toDay: fmt(Math.min(to, now + 60000) - 1), historyStart };
}

const STR = ["host", "path", "served_by", "referrer_host", "utm_source", "utm_medium", "utm_campaign",
  "utm_content", "utm_term", "utm_id", "gclid", "gbraid", "wbraid", "fbclid", "ttclid", "msclkid", "li_fat_id",
  "device", "country"];

function clean(v, max = 300) {
  if (v == null || v === "") return null;
  return String(v).slice(0, max);
}

export function toRow(body) {
  const t = {};
  for (const k of STR) t[k] = clean(body[k]);
  for (const k of ["utm_source", "utm_medium"]) if (t[k]) t[k] = t[k].toLowerCase();
  const cid = typeof body.cid === "string" && /^[A-Za-z0-9]{8,40}$/.test(body.cid) ? body.cid : null;
  const [channel, channel_source] = channelOf({ ...t, cid });
  return {
    cid,
    vid: clean(body.vid, 64),
    ts: Number.isFinite(body.ts) ? body.ts : Date.now(),
    env: body.env === "live" ? "live" : "preview",
    status: Number.isFinite(body.status) ? body.status : null,
    ...t,
    channel,
    channel_source: clean(channel_source, 120),
    new_visitor: body.new_visitor ? 1 : 0,
    new_session: body.new_session ? 1 : 0,
  };
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (req.method === "POST" && url.pathname === "/ingest") {
      let body;
      try { body = await req.json(); } catch { return new Response("bad json", { status: 400 }); }
      const row = toRow(body);
      if (!row.vid || !/^[0-9a-f-]{36}$/.test(row.vid)) return new Response("bad vid", { status: 400 });
      const cols = Object.keys(row);
      await env.DB.prepare(`INSERT INTO touches (${cols.join(",")}) VALUES (${cols.map(() => "?").join(",")})`)
        .bind(...cols.map((c) => row[c])).run();
      return new Response(null, { status: 204 });
    }
    // Dashboard pages: Cloudflare Access login required (DEV_NO_AUTH only exists in local .dev.vars).
    if (req.method === "GET" && ["/", "/people", "/health"].includes(url.pathname)) {
      const who = env.DEV_NO_AUTH === "1" ? "dev" : await accessEmail(req, env.ACCESS_TEAM_DOMAIN, env.ACCESS_AUD);
      if (!who) return new Response(deniedPage(), { status: 403, headers: { "content-type": "text/html; charset=utf-8" } });
      const r = parseRange(url, Date.parse(env.HISTORY_START));
      let html;
      if (url.pathname === "/health") html = healthPage(await loadHealth(env, r.from, r.to), r);
      else {
        const data = await loadReport(env, r.from, r.to);
        if (url.pathname === "/people") html = peoplePage(data, r, env.GHL_LOCATION_ID);
        else {
          const view = ["any", "first", "last"].includes(url.searchParams.get("view")) ? url.searchParams.get("view") : "any";
          html = overviewPage(data, r, view);
        }
      }
      return new Response(html, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "private, no-store" } });
    }
    return new Response("not found", { status: 404 });
  },

  // Every 15 min: pull new GHL bookings and link visitors to contacts (src/identity.js).
  async scheduled(_event, env, ctx) {
    // No GHL key (offline demo, or secret not added yet): note it in the run log and call nothing.
    if (!env.GHL_TOKEN) {
      ctx.waitUntil(env.DB.prepare("INSERT INTO runs (ts, ok, summary) VALUES (?,?,?)")
        .bind(Date.now(), 0, "skipped: GHL_TOKEN is not set, no GHL call made").run());
      return;
    }
    ctx.waitUntil(run(env).catch(async (err) => {
      await env.DB.prepare("INSERT INTO runs (ts, ok, summary) VALUES (?,?,?)")
        .bind(Date.now(), 0, String(err?.message || err)).run();
    }));
  },
};
