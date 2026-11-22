// Server-rendered pages: Overview (/), People (/people), Health (/health). Same look as the funnel dashboard.
import { byChannel } from "./report.js";

export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const pct = (a, b) => (b ? `${Math.round((a / b) * 100)}%` : "—");
const TZ = "America/Chicago";
const when = (ms) => new Date(ms).toLocaleString("en-US", { timeZone: TZ, month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
const day = (ms) => new Date(ms).toLocaleDateString("en-CA", { timeZone: TZ });

const NAMES = {
  meta_paid: "Meta ads", google_paid: "Google ads", bing_paid: "Bing ads", tiktok_paid: "TikTok ads", linkedin_paid: "LinkedIn ads",
  other_paid: "Other paid", organic_social: "Organic social", organic_search: "Organic search", ai_search: "AI search (ChatGPT etc.)",
  email: "Email", sms: "SMS", referral: "Referral sites", campaign_other: "Other tagged links", direct: "Direct / unknown source",
  internal: "Internal", unknown: "No data",
};
export const chName = (c) => NAMES[c] ?? c;
const chip = (p) => (p ? `${esc(chName(p.channel))}${p.source && !["meta", "google"].includes(p.source) ? ` <span class="muted">(${esc(p.source)})</span>` : ""}` : "—");

const CSS = `
:root{--bg:#f7f6f3;--card:#fff;--ink:#1d1d1b;--muted:#6b6a66;--line:#e4e2dc;--good:#1f7a4d;--bad:#b4372f;--warn:#a86b00;--accent:#2b4c7e;--bar:#c9d6ea}
@media (prefers-color-scheme:dark){:root{--bg:#141413;--card:#1e1e1c;--ink:#ecebe7;--muted:#a3a29c;--line:#33322f;--good:#5cc28e;--bad:#e8776d;--warn:#e0a83a;--accent:#8fb0e3;--bar:#3a4a63}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:15px/1.45 -apple-system,BlinkMacSystemFont,"Segoe UI",Inter,sans-serif}
main{max-width:1080px;margin:0 auto;padding:24px 16px 64px}a{color:var(--accent)}
h1{font-size:24px;margin:0}h2{font-size:13px;letter-spacing:.06em;text-transform:uppercase;color:var(--muted);margin:32px 0 10px}
.sub,.muted{color:var(--muted)}.sub{font-size:13px;margin-top:4px}.muted{font-size:12px}
nav{display:flex;gap:16px;margin:0 0 18px;font-size:14px;flex-wrap:wrap}nav a{text-decoration:none}nav a.on{font-weight:650;color:var(--ink)}
.tiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:10px}
.tile{background:var(--card);border:1px solid var(--line);border-radius:10px;padding:12px 14px}.tile .k{font-size:12px;color:var(--muted)}.tile .v{font-size:22px;font-weight:650;margin-top:2px}.tile .n{font-size:12px;color:var(--muted)}
.card{background:var(--card);border:1px solid var(--line);border-radius:10px;padding:16px}.scroll{overflow-x:auto}
table{width:100%;border-collapse:collapse;font-size:14px}th,td{text-align:left;padding:8px 6px;border-bottom:1px solid var(--line);vertical-align:top}th{font-size:12px;color:var(--muted);font-weight:600}
td.num,th.num{text-align:right;font-variant-numeric:tabular-nums}
.bar{display:flex;align-items:center;gap:8px}.bar i{display:block;height:8px;border-radius:4px;background:var(--bar);min-width:2px}
.range{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-top:14px}.chip{padding:4px 10px;border:1px solid var(--line);border-radius:6px;text-decoration:none;font-size:14px;background:var(--card);color:var(--accent)}
.chip.on{background:var(--accent);color:#fff;border-color:var(--accent)}
form.custom{display:flex;gap:6px;align-items:center;font-size:14px}form.custom input{font:inherit;padding:4px 6px;border:1px solid var(--line);border-radius:6px;background:var(--card);color:var(--ink)}
form.custom button{font:inherit;padding:4px 10px;border-radius:6px;border:1px solid var(--accent);background:var(--accent);color:#fff;cursor:pointer}
.note{font-size:13px;color:var(--muted);margin-top:10px}.tag{display:inline-block;font-size:11px;padding:1px 7px;border-radius:99px;border:1px solid currentColor;margin-left:4px;white-space:nowrap}
.good{color:var(--good)}.bad{color:var(--bad)}.warn{color:var(--warn)}
details summary{cursor:pointer}details ol{margin:8px 0 4px;padding-left:20px;font-size:13px}details li{margin:2px 0}
@media(max-width:720px){table{font-size:13px}.hide-sm{display:none}}
`;

function shell(title, active, body, rangeQs) {
  const link = (href, label) => `<a href="${href}${rangeQs}" class="${active === href ? "on" : ""}">${label}</a>`;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title><style>${CSS}</style></head><body><main>
<nav>${link("/", "Overview")}${link("/people", "People")}${link("/health", "Health")}<a href="#">Funnel dashboard ↗</a></nav>
${body}</main></body></html>`;
}

function rangePicker(path, r, extra = "") {
  const c = (key, label) => `<a class="chip ${r.key === key ? "on" : ""}" href="${path}?range=${key}${extra}">${label}</a>`;
  return `<div class="range">${c("all", "All time")}${c("7d", "Last 7 days")}${c("30d", "Last 30 days")}${c("month", "This month")}
<form class="custom" method="get" action="${path}"><input type="date" name="from" value="${esc(r.fromDay)}"> to <input type="date" name="to" value="${esc(r.toDay)}">
${extra ? extra.split("&").filter(Boolean).map((kv) => { const [k, v] = kv.split("="); return `<input type="hidden" name="${esc(k)}" value="${esc(v)}">`; }).join("") : ""}<button>Go</button></form></div>
<div class="sub">${esc(r.label)} · bookings since tracking started ${esc(day(r.historyStart))}</div>`;
}

export function overviewPage({ rows, visitors }, r, view) {
  const total = rows.length;
  const tracked = rows.filter((x) => x.basis === "tracked").length;
  const ghl = rows.filter((x) => x.basis === "ghl").length;
  const showed = rows.filter((x) => x.showed).length, closed = rows.filter((x) => x.closed).length, bought = rows.filter((x) => x.bought).length;
  const newVisitors = visitors.filter((v) => v.channel !== "internal").reduce((s, v) => s + v.n, 0);
  const chans = byChannel(rows, visitors, view);
  const maxB = Math.max(1, ...chans.map((c) => c.booked));
  const v = (key, label) => `<a class="chip ${view === key ? "on" : ""}" href="/?view=${key}&${r.qs}">${label}</a>`;
  const viewNote = {
    any: "Each booking counts once for every channel that touched it before booking, so the rows add up to more than the total.",
    first: "Each booking counts for the channel that first brought that person to the site.",
    last: "Each booking counts for the last channel that brought them back before they booked.",
  }[view];
  const body = `
<h1>Lead attribution</h1>${rangePicker("/", r, `&view=${view}`)}
<h2>Totals</h2>
<div class="tiles">
<div class="tile"><div class="k">New visitors</div><div class="v">${newVisitors.toLocaleString()}</div><div class="n">first visit in range</div></div>
<div class="tile"><div class="k">Booked calls</div><div class="v">${total}</div><div class="n">one per person, not cancelled</div></div>
<div class="tile"><div class="k">Path tracked</div><div class="v">${pct(tracked, total)}</div><div class="n">${tracked} tracked · ${ghl} from GHL only</div></div>
<div class="tile"><div class="k">Showed</div><div class="v">${showed}</div><div class="n">${pct(showed, total)} of booked</div></div>
<div class="tile"><div class="k">Closed</div><div class="v">${closed}</div><div class="n">GHL Sales stage</div></div>
<div class="tile"><div class="k">Bought</div><div class="v">${bought}</div><div class="n">Whop, same email</div></div>
</div>
<h2>By channel</h2>
<div class="range" style="margin-top:0">${v("any", "Any touch")}${v("first", "First touch")}${v("last", "Last touch")}</div>
<p class="note" style="margin-top:6px">${viewNote}</p>
<div class="card scroll"><table>
<tr><th>Channel</th><th class="num">New visitors</th><th>Booked</th><th class="num hide-sm">Tracked</th><th class="num">Showed</th><th class="num">Closed</th><th class="num">Bought</th><th class="num hide-sm">Visit → book</th></tr>
${chans.map((c) => `<tr><td>${esc(chName(c.channel))}${c.sources.size ? `<div class="muted">${[...c.sources].sort((a, b) => b[1] - a[1]).slice(0, 4).map(([s, n]) => `${esc(s)} ${n}`).join(" · ")}</div>` : ""}</td>
<td class="num">${c.visitors || "—"}</td>
<td><div class="bar"><i style="width:${Math.round((c.booked / maxB) * 120)}px"></i>${c.booked}</div></td>
<td class="num hide-sm">${c.booked ? pct(c.tracked, c.booked) : "—"}</td>
<td class="num">${c.showed}</td><td class="num">${c.closed}</td><td class="num">${c.bought}</td>
<td class="num hide-sm">${c.visitors && view === "first" ? pct(c.booked, c.visitors) : "—"}</td></tr>`).join("") || `<tr><td colspan="8" class="muted">No data in this range yet.</td></tr>`}
</table></div>
<p class="note"><b>Tracked</b> = we saw this person's visits on the site before they booked. Bookings we couldn't link use GHL's own UTM record instead (paid clicks only, no full path).
Views with no click (someone watched a Reel but never tapped) can't show up here. That needs the "how did you hear about us" question (phase 4).
${view !== "first" ? "Visit → book is only shown on the first-touch view." : ""}</p>`;
  return shell("Lead attribution", "/", body, `?${r.qs}`);
}

const GHL_CONTACT = (loc, id) => `https://app.gohighlevel.com/v2/location/${loc}/contacts/detail/${encodeURIComponent(id)}`;
const METHOD = { cid: ["exact", "good"], click_id: ["exact (ad click)", "good"], confirm_time: ["probable", "warn"] };

export function peoplePage({ rows }, r, loc) {
  const list = [...rows].sort((a, b) => b.booked_at - a.booked_at);
  const status = (x) => x.bought ? `<span class="good">Bought</span>` : x.closed ? `<span class="good">Closed</span>` : x.showed ? "Showed"
    : x.stage ? esc(x.stage) : x.start_at > Date.now() ? `<span class="muted">Upcoming</span>` : `<span class="muted">No deal stage</span>`;
  const body = `
<h1>People</h1>${rangePicker("/people", r)}
<p class="note">Every booked call in range, newest first, with the channels that brought them in. Open a row to see each visit.</p>
<div class="card scroll"><table>
<tr><th>Booked</th><th>Path to booking</th><th class="hide-sm">Link</th><th>Outcome</th><th></th></tr>
${list.map((x) => {
    const path = x.basis === "tracked"
      ? `<details><summary>${x.any.map(chip).join(" → ")} <span class="muted">· ${x.touches.length} visit${x.touches.length === 1 ? "" : "s"}${x.days != null && x.days >= 0.05 ? ` over ${x.days < 1 ? `${Math.round(x.days * 24)} h` : `${x.days.toFixed(1)} days`}` : ""}</span></summary>
<ol>${x.touches.map((t) => `<li>${esc(when(t.ts))} · <b>${esc(chName(t.channel))}</b>${t.channel_source ? ` (${esc(t.channel_source)})` : ""} → ${esc(t.path)}${t.utm_campaign ? ` <span class="muted">campaign ${esc(t.utm_campaign)}${t.utm_content ? `, ad ${esc(t.utm_content)}` : ""}</span>` : ""} <span class="muted">${esc(t.device)}</span></li>`).join("")}</ol></details>`
      : x.basis === "ghl" ? `${chip(x.first)}${x.last && x.last.channel !== x.first?.channel ? ` → ${chip(x.last)}` : ""} <span class="tag warn">GHL only</span>`
      : `<span class="muted">No data</span>`;
    const m = METHOD[x.method];
    return `<tr><td style="white-space:nowrap">${esc(when(x.booked_at))}<div class="muted">${esc(x.calendar)}</div></td><td>${path}</td>
<td class="hide-sm">${m ? `<span class="tag ${m[1]}">${m[0]}</span>` : `<span class="tag bad">not linked</span>`}</td>
<td>${status(x)}</td><td><a href="${GHL_CONTACT(loc, x.contact_id)}" target="_blank" rel="noopener">GHL ↗</a></td></tr>`;
  }).join("") || `<tr><td colspan="5" class="muted">No bookings in this range yet.</td></tr>`}
</table></div>`;
  return shell("People · Lead attribution", "/people", body, `?${r.qs}`);
}

export function healthPage(h, r) {
  const total = h.methods.reduce((s, m) => s + m.n, 0);
  const linked = h.methods.filter((m) => m.method !== "not linked").reduce((s, m) => s + m.n, 0);
  const age = h.lastTouch ? Math.round((Date.now() - h.lastTouch) / 60000) : null;
  const lastRun = h.runs[0];
  const body = `
<h1>Health</h1>${rangePicker("/health", r)}
<h2>Is it working?</h2>
<div class="tiles">
<div class="tile"><div class="k">Bookings linked</div><div class="v ${total && linked / total < 0.8 ? "warn" : "good"}">${pct(linked, total)}</div><div class="n">${linked} of ${total} · target 80%+</div></div>
<div class="tile"><div class="k">Last page view logged</div><div class="v">${age == null ? "—" : age < 60 ? `${age} min` : `${Math.round(age / 60)} h`}</div><div class="n">ago</div></div>
<div class="tile"><div class="k">Last booking sync</div><div class="v ${lastRun && !lastRun.ok ? "bad" : ""}">${lastRun ? `${Math.round((Date.now() - lastRun.ts) / 60000)} min` : "—"}</div><div class="n">${lastRun ? (lastRun.ok ? "ago, OK" : "ago, FAILED") : "no runs yet"}</div></div>
</div>
<div class="grid" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:12px;margin-top:12px">
<div class="card"><b>How bookings were linked</b><table>${h.methods.map((m) => `<tr><td>${esc(m.method === "cid" ? "Confirmation page (exact)" : m.method === "click_id" ? "Same ad click (exact)" : m.method === "confirm_time" ? "Timing (probable)" : "Not linked")}</td><td class="num">${m.n}</td></tr>`).join("") || `<tr><td class="muted">No bookings yet</td></tr>`}</table></div>
<div class="card"><b>By calendar</b><table>${h.cals.map((c) => `<tr><td>${esc(c.calendar)}</td><td class="num">${c.linked}/${c.n}</td></tr>`).join("") || `<tr><td class="muted">No bookings yet</td></tr>`}</table>
<p class="note">Some older "Copy of" calendars show a thank-you message instead of the confirmation page, so they can only link by ad click or timing.</p></div>
</div>
<h2>Page views per day (last 14 days, US Central)</h2>
<div class="card scroll"><table><tr><th>Day</th><th class="num">Page views</th><th class="num">Visitors</th></tr>
${h.daily.map((d) => `<tr><td>${esc(d.d)}</td><td class="num">${d.views}</td><td class="num">${d.visitors}</td></tr>`).join("")}</table></div>
<h2>Booking sync runs (every 15 min)</h2>
<div class="card scroll"><table><tr><th>When</th><th>Result</th></tr>
${h.runs.map((x) => `<tr><td style="white-space:nowrap">${esc(when(x.ts))}</td><td class="${x.ok ? "" : "bad"}"><code style="font-size:12px">${esc(x.summary)}</code></td></tr>`).join("")}</table></div>
<h2>Keep the team out of the numbers</h2>
<div class="card">Open <a href="https://example.com/?sc_team=1" target="_blank" rel="noopener">example.com/?sc_team=1</a> once on each phone and computer you use. Visits from that browser stop being logged.
<a href="https://example.com/?sc_team=0" target="_blank" rel="noopener">sc_team=0</a> undoes it.</div>`;
  return shell("Health · Lead attribution", "/health", body, `?${r.qs}`);
}

export const deniedPage = () => `<!doctype html><meta charset="utf-8"><title>Sign in required</title><body style="font:15px -apple-system,sans-serif;padding:40px">Sign in through Cloudflare Access to view this dashboard.</body>`;
