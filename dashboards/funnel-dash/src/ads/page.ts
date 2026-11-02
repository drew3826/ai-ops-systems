// /ads: open alert cards on top, then every account on one table (managed first, worst first).
import { esc, page } from '../pages.ts';
import { RESULT_LABELS, addDays, baseline, localNow, resultCount, sumDays, type Day } from './rules.ts';
import { resultType, type AccountRow } from './sync.ts';

export interface AlertRow { id: number; account_id: string; name: string; rule: string; severity: string; title: string; detail: string; action: string; status: string; opened_at: string; sent_at: string | null; snooze_until: string | null }
export interface RunRow { kind: string; run_at: string; ok: number; calls: number; note: string }

const usd = (x: number | null | undefined) => (x == null || !isFinite(x) ? '—' : `$${Math.round(x).toLocaleString('en-US')}`);
const usd2 = (x: number | null | undefined) => (x == null || !isFinite(x) ? '—' : `$${x.toFixed(x < 100 ? 2 : 0)}`);
const STATUS: Record<number, string> = { 1: 'Active', 2: 'Disabled', 3: 'Payment failed', 7: 'Risk review', 8: 'Pending settlement', 9: 'Billing grace', 100: 'Closing', 101: 'Closed' };
const SEV: Record<string, number> = { urgent: 0, today: 1, digest: 2 };
const ADS_CSS = `.dot{display:inline-block;width:9px;height:9px;border-radius:50%;margin-right:8px;vertical-align:middle}.dot.good{background:var(--good)}.dot.warn{background:var(--warn)}.dot.bad{background:var(--bad)}.dot.idle{background:var(--line)}
.muted{color:var(--muted)}.small{font-size:12px}tr.watch td{opacity:.8}
.acards{display:grid;gap:10px}.acard{background:var(--card);border:1px solid var(--line);border-left:4px solid var(--bad);border-radius:10px;padding:12px 14px}.acard.snoozed{opacity:.6;border-left-color:var(--line)}
.ahead{margin-bottom:4px}.sev{font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:.05em;margin-right:6px}.sev.urgent{color:var(--bad)}.sev.today{color:var(--warn)}.sev.digest{color:var(--accent)}
.do{margin-top:4px}.abtns{margin-top:8px;display:flex;gap:8px}button,.mini{font:inherit;font-size:13px;padding:4px 10px;border-radius:6px;border:1px solid var(--accent);background:var(--card);color:var(--accent);cursor:pointer}
.top{display:flex;justify-content:space-between;align-items:flex-end;flex-wrap:wrap;gap:10px}
main{max-width:1400px}.acard.today{border-left-color:var(--warn)}.acard.digest{border-left-color:var(--accent)}table.adtable{font-size:13px}table.adtable td,table.adtable th{white-space:nowrap}table.adtable td.adname{white-space:normal;min-width:220px;max-width:320px}tr.total td{background:var(--bg);font-weight:600}\na.acct{color:var(--ink);text-decoration:none;font-weight:600}a.acct:hover{color:var(--accent);text-decoration:underline}
.picker{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin:8px 0}.picker .custom input{width:auto;padding:4px 6px}.warn{color:var(--warn)}.up{color:var(--good)}.down{color:var(--bad)}\n.strip{background:var(--card);border:1px solid var(--line);border-left:4px solid var(--warn);border-radius:10px;padding:10px 14px;margin:16px 0}.strip.urgent{border-left-color:var(--bad)}.strip.ok{border-left-color:var(--good);color:var(--muted)}.strip summary{cursor:pointer}.strip .acards{margin-top:10px}\n.sticky-bar{position:sticky;top:0;z-index:5;background:var(--bg);padding:4px 0;border-bottom:1px solid var(--line)}\n.tablewrap{padding:0;overflow:auto;max-height:78vh}table.sticky thead th{position:sticky;top:0;z-index:2;background:var(--card);box-shadow:inset 0 -1px 0 var(--line)}table.sticky td.first,table.sticky th.first{position:sticky;left:0;background:var(--card);z-index:1}table.sticky thead th.first{z-index:3}table.sticky td,table.sticky th{padding-left:10px;padding-right:10px}\ntr.detail>td{background:var(--bg);padding:10px}tr.detail td.first{position:static}.exp{border:1px solid var(--line);background:var(--bg);color:var(--accent);padding:0;width:22px;height:22px;line-height:20px;font-size:12px;border-radius:5px;margin-right:8px;cursor:pointer;transition:transform .15s}.exp.open{transform:rotate(90deg)}\ndetails.inactive{margin-top:10px}details.inactive summary{cursor:pointer;color:var(--muted);padding:6px 0}th.sortable{cursor:pointer;user-select:none}th.sortable:hover{color:var(--accent)}th.sorted-desc::after{content:' ▼'}th.sorted-asc::after{content:' ▲'}\n.legend span{display:inline-flex;align-items:center;gap:6px;margin-right:14px}.legend b{width:10px;height:10px;border-radius:2px;display:inline-block}`;
const ADS_JS = `<script>
const post = async (u, btn) => { btn.disabled = true; const r = await fetch(u, { method: 'POST' }); if (!r.ok) { alert('Failed: ' + (await r.text()).slice(0, 200)); btn.disabled = false; return; } location.reload(); };
document.querySelectorAll('[data-a]').forEach(b => b.onclick = () => post('/api/ads/alert?id=' + b.dataset.a + '&do=' + b.dataset.do, b));
document.querySelectorAll('[data-acct]').forEach(b => b.onclick = () => post('/api/ads/account?id=' + b.dataset.acct + '&managed=' + b.dataset.managed, b));
const rf = document.getElementById('refresh'); if (rf) rf.onclick = () => { rf.textContent = 'Pulling…'; post('/api/ads/refresh?id=' + rf.dataset.id, rf); };
document.querySelectorAll('[data-exp]').forEach(b => b.onclick = async () => {
  const row = document.getElementById('d-' + b.dataset.exp); const opening = row.hidden; row.hidden = !opening; b.classList.toggle('open', opening);
  if (opening && !row.dataset.loaded) { row.dataset.loaded = '1'; const r = await fetch('/ads/a/' + b.dataset.exp + '/ads' + location.search); row.querySelector('td').innerHTML = r.ok ? await r.text() : 'Could not load ads.'; }
});
const la = document.getElementById('loadall'); if (la) la.onclick = async () => { la.disabled = true; la.textContent = 'Pulling from Meta…'; const r = await fetch('/ads/all?' + la.dataset.qs); la.parentElement.outerHTML = r.ok ? await r.text() : '<div class="card bad">Could not load ads.</div>'; wireSort(); };
function wireSort() { document.querySelectorAll('table.sortable-table').forEach(t => t.querySelectorAll('th.sortable').forEach(th => { if (th.dataset.w) return; th.dataset.w = 1; th.onclick = () => {
  const i = [...th.parentElement.children].indexOf(th), body = t.tBodies[0], desc = !th.classList.contains('sorted-desc');
  t.querySelectorAll('th').forEach(x => x.classList.remove('sorted-desc', 'sorted-asc')); th.classList.add(desc ? 'sorted-desc' : 'sorted-asc');
  const val = tr => { const c = tr.children[i]; const v = c.dataset.v ?? c.textContent; const n = parseFloat(v); return v === '' ? null : isNaN(n) ? v.toLowerCase() : n; };
  [...body.rows].sort((a, b) => { const x = val(a), y = val(b); if (x == null) return 1; if (y == null) return -1; return (x < y ? -1 : x > y ? 1 : 0) * (desc ? -1 : 1); }).forEach(r => body.appendChild(r));
}; })); }
wireSort();
const s = document.getElementById('sync'); if (s) s.onclick = () => { s.textContent = 'Pulling…'; post('/api/ads/sync', s); };
</script>`;

function spark(vals: number[]) {
  const max = Math.max(...vals, 1), W = 84, H = 22;
  const pts = vals.map((v, i) => `${((i / Math.max(1, vals.length - 1)) * W).toFixed(1)},${(H - 2 - (v / max) * (H - 4)).toFixed(1)}`).join(' ');
  return `<svg class="spark" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" aria-label="Daily spend"><polyline points="${pts}" fill="none" stroke="var(--accent)" stroke-width="1.5"/></svg>`;
}

// ---- date range (shared by /ads and the client pages) ----

export interface Range { key: string; from: string; to: string; label: string; qs: string }
const PRESETS: [string, string][] = [['today', 'Today'], ['yesterday', 'Yesterday'], ['7d', '7 days'], ['14d', '14 days'], ['30d', '30 days'], ['90d', '90 days'], ['this_month', 'This month'], ['last_month', 'Last month']];
const isDay = (x: string | null): x is string => !!x && /^\d{4}-\d{2}-\d{2}$/.test(x);
const fmtDay = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
const lastOfMonth = (m: string) => new Date(Date.UTC(+m.slice(0, 4), +m.slice(5, 7), 0)).toISOString().slice(0, 10);
const prevMonthOf = (m: string) => new Date(Date.UTC(+m.slice(0, 4), +m.slice(5, 7) - 2, 1)).toISOString().slice(0, 7);
export const rangeDays = (r: { from: string; to: string }) => Math.round((Date.parse(r.to) - Date.parse(r.from)) / 86_400_000) + 1;

// ?range=<preset> or ?from=&to= (custom). Presets are relative to `today` (the account's own day). Default: last 7 days.
export function resolveRange(q: URLSearchParams, today: string): Range {
  const from = q.get('from'), to = q.get('to');
  if (isDay(from) && isDay(to) && from <= to) {
    const t = to > today ? today : to;
    return { key: 'custom', from, to: t, label: `${fmtDay(from)} – ${fmtDay(t)}`, qs: `from=${from}&to=${t}` };
  }
  const y = addDays(today, -1), m = today.slice(0, 7);
  const mk = (key: string, f: string, t: string, label: string) => ({ key, from: f, to: t, label, qs: `range=${key}` });
  switch (q.get('range')) {
    case 'today': return mk('today', today, today, 'Today');
    case 'yesterday': return mk('yesterday', y, y, 'Yesterday');
    case '14d': return mk('14d', addDays(y, -13), y, 'Last 14 days');
    case '30d': return mk('30d', addDays(y, -29), y, 'Last 30 days');
    case '90d': return mk('90d', addDays(y, -89), y, 'Last 90 days');
    case 'this_month': return mk('this_month', `${m}-01`, today, 'This month');
    case 'last_month': { const pm = prevMonthOf(m); return mk('last_month', `${pm}-01`, lastOfMonth(pm), 'Last month'); }
    default: return mk('7d', addDays(y, -6), y, 'Last 7 days');
  }
}
const prevRange = (r: Range) => { const n = rangeDays(r); return { from: addDays(r.from, -n), to: addDays(r.from, -1) }; };

function picker(r: Range, path: string) {
  const chips = PRESETS.map(([k, l]) => `<a class="chip ${r.key === k ? 'on' : ''}" href="${path}?range=${k}">${l}</a>`).join('');
  return `<form class="range picker" method="get" action="${path}">${chips}
    <span class="custom"><input type="date" name="from" value="${r.from}" aria-label="From"> – <input type="date" name="to" value="${r.to}" aria-label="To"><button type="submit">Apply</button></span></form>`;
}

// Spend and results for a range in the account's own days. Today's spend comes from the live status check.
function rangeSum(a: AccountRow, days: Day[], from: string, to: string, type: string | null, today: string) {
  const s = sumDays(days, from, to < today ? to : addDays(today, -1), type);
  if (to >= today && from <= today) {
    const d = days.find(x => x.day === today);
    s.spend += a.today_day === today ? a.today_spend ?? 0 : d?.spend ?? 0;
    if (d && type) s.results += sumDays([d], today, today, type).results;
    s.clicks += d?.clicks ?? 0;
  }
  return { ...s, cpr: s.results > 0 ? s.spend / s.results : null };
}

export function accountStats(a: AccountRow, days: Day[], r: Range) {
  const { day: today } = localNow(a.timezone);
  const type = resultType(a, days.filter(d => d.day >= addDays(today, -35)));
  const cur = rangeSum(a, days, r.from, r.to, type, today);
  const p = prevRange(r), prev = rangeSum(a, days, p.from, p.to, type, today);
  const base = baseline(days, today, type);
  const month = today.slice(0, 7), dayOfMonth = Number(today.slice(8, 10));
  const mtd = rangeSum(a, days, `${month}-01`, today, null, today).spend;
  const dim = Number(lastOfMonth(month).slice(8, 10));
  const projected = dayOfMonth > 1 ? (sumDays(days, `${month}-01`, addDays(today, -1), null).spend / (dayOfMonth - 1)) * dim : null;
  const ratio = cur.cpr != null && base.cpr != null ? cur.cpr / base.cpr : null;
  const n = Math.min(rangeDays(r), 120);
  const trend = Array.from({ length: n }, (_, i) => days.find(d => d.day === addDays(r.to, i - n + 1))?.spend ?? 0);
  const firstDay = days.length ? days[0].day : null;
  return { type, today: a.today_day === today ? a.today_spend ?? 0 : 0, cur, prev, base, mtd, projected, ratio, trend, partial: !(a as { backfilled_at?: string | null }).backfilled_at && (!firstDay || firstDay > r.from) };
}

const change = (cur: number, prev: number) => {
  if (!prev) return '';
  const c = (cur - prev) / prev;
  return `<span class="muted">${c > 0 ? '▲' : '▼'} ${Math.abs(c * 100).toFixed(0)}%</span>`;
};

export interface AllAdsInput { a: AccountRow; days: Day[]; stats: AdStatRow[]; ads: AdRow[] }

export function adsPage(o: { accounts: AccountRow[]; days: Map<string, Day[]>; alerts: AlertRow[]; runs: RunRow[]; who: string; owner: boolean; slackOn: boolean; q: URLSearchParams; today: string; allAds: string | null }) {
  const R = resolveRange(o.q, o.today); // label + picker; each account resolves the same preset in its own timezone
  const live = o.alerts.filter(x => x.status === 'open' || x.status === 'snoozed').sort((a, b) => SEV[a.severity] - SEV[b.severity] || a.opened_at.localeCompare(b.opened_at));
  const open = live.filter(x => x.status === 'open');
  const openBy = new Map<string, AlertRow[]>();
  for (const x of open) openBy.set(x.account_id, [...(openBy.get(x.account_id) ?? []), x]);

  const cards = live.map(x => `<div class="acard ${x.status} ${esc(x.severity)}"><div class="ahead"><span class="sev ${esc(x.severity)}">${x.severity === 'urgent' ? 'Urgent' : x.severity === 'today' ? 'Today' : 'Digest'}</span>
      <a class="acct" href="/ads/a/${esc(x.account_id)}?${R.qs}">${esc(x.name)}</a> · ${esc(x.title)}${x.status === 'snoozed' ? ` <span class="muted">(snoozed to ${esc((x.snooze_until ?? '').slice(0, 16).replace('T', ' '))} UTC)</span>` : ''}</div>
      <div>${esc(x.detail)}</div><div class="do"><b>Do this:</b> ${esc(x.action)}</div>
      <div class="muted small">Opened ${esc(x.opened_at.slice(0, 16))} UTC · ${x.sent_at ? 'sent to Slack' : o.slackOn ? 'not sent yet (waits for 7am–9pm Central)' : 'Slack not connected yet'}</div>
      <div class="abtns"><button data-a="${x.id}" data-do="fixed">Fixed</button><button data-a="${x.id}" data-do="snooze">Snooze 1 day</button></div></div>`).join('');
  const strip = open.length
    ? `<details class="strip ${open.some(x => x.severity === 'urgent') ? 'urgent' : ''}"><summary><b>${open.length} need${open.length === 1 ? 's' : ''} attention</b> · ${open.map(x => `${esc(x.name)}: ${esc(x.title.toLowerCase())}`).join(' · ')}</summary><div class="acards">${cards}</div></details>`
    : `<div class="strip ok">Nothing needs attention right now.${live.length ? ` (${live.length} snoozed)` : ''}</div>`;

  const rows = o.accounts.map(a => ({ a, s: accountStats(a, o.days.get(a.id) ?? [], resolveRange(o.q, localNow(a.timezone).day)), al: openBy.get(a.id) ?? [] }))
    .sort((x, y) => Number(y.a.managed) - Number(x.a.managed) || (y.al.length ? 1 : 0) - (x.al.length ? 1 : 0) || y.s.cur.spend - x.s.cur.spend);
  const tot = rows.reduce((t, { s }) => ({ spend: t.spend + s.cur.spend, prev: t.prev + s.prev.spend }), { spend: 0, prev: 0 });
  const partial = rows.some(({ s }) => s.partial && s.cur.spend > 0);
  const active = rows.filter(({ a, s, al }) => s.cur.spend > 0 || s.today > 0 || al.length || (a.status != null && a.status !== 1 && a.managed));
  const inactive = rows.filter(x => !active.includes(x));
  const cols = o.owner ? 10 : 9;

  const tr = ({ a, s, al }: typeof rows[number], expand: boolean) => {
    const dot = a.status != null && a.status !== 1 ? 'bad' : al.some(x => x.severity === 'urgent') ? 'bad' : al.length ? 'warn' : s.cur.spend > 0 ? 'good' : 'idle';
    const r = s.ratio, rc = r == null ? '' : r >= 1.5 ? 'bad' : r <= 0.8 ? 'good' : '';
    const label = a.result_label ?? (s.type ? RESULT_LABELS[s.type] : null);
    return `<tr class="${a.managed ? '' : 'watch'}"><td class="first">${expand ? `<button class="exp" data-exp="${esc(a.id)}" aria-label="Show ads">▸</button>` : ''}<span class="dot ${dot}"></span><a class="acct" href="/ads/a/${esc(a.id)}?${R.qs}">${esc(a.name)}</a><div class="muted small">${a.managed ? 'Managed' : 'Watch only'}${a.status != null && a.status !== 1 ? ` · <span class="bad">${esc(STATUS[a.status] ?? 'Status ' + a.status)}</span>` : ''}${al.length ? ` · ${al.length} alert${al.length > 1 ? 's' : ''}` : ''}</div></td>
      <td class="num">${usd(s.today)}</td><td class="num">${usd(s.cur.spend)}<div class="small">${change(s.cur.spend, s.prev.spend)}</div></td>
      <td>${esc(label ?? '—')}<div class="muted small">${s.type ? `${s.cur.results} in range` : ''}</div></td>
      <td class="num">${usd2(s.cur.cpr)}</td><td class="num">${usd2(s.base.cpr)}</td><td class="num ${rc}">${r == null ? '—' : r.toFixed(2) + 'x'}</td>
      <td class="num">${usd(s.mtd)}<div class="muted small">${s.projected != null ? `on pace for ${usd(s.projected)}` : ''}</div></td>
      <td>${spark(s.trend)}</td>
      ${o.owner ? `<td><button class="mini" data-acct="${esc(a.id)}" data-managed="${a.managed ? 0 : 1}">${a.managed ? 'Make watch-only' : 'Manage'}</button></td>` : ''}</tr>
      ${expand ? `<tr class="detail" id="d-${esc(a.id)}" hidden><td colspan="${cols}"><div class="dload muted">Loading ads…</div></td></tr>` : ''}`;
  };
  const head = `<thead><tr><th class="first">Account</th><th class="num">Today</th><th class="num">Spend</th><th>Main result</th>
<th class="num">Cost / result</th><th class="num">30-day avg</th><th class="num">vs avg</th><th class="num">This month</th><th>Daily spend</th>${o.owner ? '<th></th>' : ''}</tr></thead>`;

  const last = (k: string) => o.runs.find(r => r.kind.startsWith(k));
  const runLine = ['status', 'daily'].map(k => { const r = last(k); return r ? `${k === 'status' ? 'Status check' : 'Daily numbers'}: ${r.run_at.slice(0, 16)} UTC${r.ok ? '' : ' (failed)'}` : `${k}: never`; }).join(' · ');

  return page('Ads', `<style>${ADS_CSS}</style>
<div class="top"><div><h1>Ads</h1><div class="sub">Signed in as ${esc(o.who)} · <a href="/">Funnels</a> · ${esc(runLine)}</div></div>
${o.owner ? '<button id="sync">Pull from Meta now</button>' : ''}</div>
${strip}
<div class="sticky-bar">${picker(R, '/ads')}</div>
<div class="tiles" style="margin:12px 0"><div class="tile"><div class="k">Spend, all accounts · ${esc(R.label)}</div><div class="v">${usd(tot.spend)}</div><div class="n">${change(tot.spend, tot.prev)} vs the ${rangeDays(R)} days before</div></div>
<div class="tile"><div class="k">Accounts spending</div><div class="v">${rows.filter(x => x.s.cur.spend > 0).length}</div><div class="n">of ${rows.length} on the token</div></div>
<div class="tile"><div class="k">Open alerts</div><div class="v ${open.some(x => x.severity === 'urgent') ? 'bad' : ''}">${open.length}</div><div class="n">${open.filter(x => x.severity === 'urgent').length} urgent</div></div></div>
${partial ? '<p class="warn small">Some accounts only have history from part of this range so far (older days fill in over the next few hours).</p>' : ''}

<h2>Accounts · ${esc(R.label)} <span class="muted" style="text-transform:none;letter-spacing:0">· ▸ shows that account's ads here</span></h2>
<div class="card tablewrap"><table class="sticky">${head}<tbody>${active.map(x => tr(x, true)).join('')}</tbody></table></div>
${inactive.length ? `<details class="inactive"><summary>Inactive (${inactive.length}): no spend in this range</summary><div class="card tablewrap"><table class="sticky">${head}<tbody>${inactive.map(x => tr(x, false)).join('')}</tbody></table></div></details>` : ''}
<p class="muted small">Spend, results and cost per result are for ${esc(R.label.toLowerCase())}; ▲▼ compares with the same number of days before. 30-day avg = the account's own cost per result over the 30 days ending 4 days ago (no targets); "vs avg" over 1.5x is red. Watch-only accounts never send alerts.</p>

<h2 id="all">All ads, every client · ${esc(R.label)}</h2>
${o.allAds ?? `<div class="card"><p>Ad numbers for this range come straight from Meta (about one call per account, roughly 20 seconds).</p><button id="loadall" data-qs="${esc(R.qs)}">Load all ads for ${esc(R.label.toLowerCase())}</button></div>`}
${ADS_JS}`);
}

// Every ad across accounts, one table. Results and "vs avg" use each account's own result type and average.
export function allAdsTable(list: AllAdsInput[], r: Range) {
  type Row = { a: AccountRow; x: AdStatRow; st?: AdRow; label: string; results: number; cpr: number | null; ratio: number | null };
  const rows: Row[] = [];
  for (const { a, days, stats, ads } of list) {
    const { day: today } = localNow(a.timezone);
    const type = resultType(a, days.filter(d => d.day >= addDays(today, -35)));
    const base = baseline(days, today, type).cpr;
    const label = a.result_label ?? (type ? RESULT_LABELS[type] : null) ?? '—';
    const st = new Map(ads.map(x => [x.ad_id, x]));
    for (const x of stats) {
      if (x.spend <= 0) continue;
      const results = type && x.actions ? resultCount(JSON.parse(x.actions), type) : 0;
      const cpr = results ? x.spend / results : null;
      rows.push({ a, x, st: st.get(x.ad_id), label, results, cpr, ratio: cpr != null && base ? cpr / base : null });
    }
  }
  if (!rows.length) return '<div class="card muted">No ads with spend in this range yet.</div>';
  rows.sort((p, q) => q.x.spend - p.x.spend);
  const pct = (n: number, d: number, k = 2) => (d ? ((n / d) * 100).toFixed(k) + '%' : '—');
  const v = (n: number | null) => (n == null || !isFinite(n) ? '' : String(n));
  const body = rows.map(({ a, x, st, label, results, cpr, ratio }) => {
    const bad = st && (st.effective_status === 'DISAPPROVED' || st.effective_status === 'WITH_ISSUES');
    const rc = ratio == null ? '' : ratio >= 1.5 ? 'bad' : ratio <= 0.8 ? 'good' : '';
    const hook = x.video_3s && x.impressions ? x.video_3s / x.impressions : null, hold = x.video_3s ? x.thruplay / x.video_3s : null;
    return `<tr><td class="first adname">${esc(x.ad_name)}<div class="small muted">${esc(x.campaign_name)} › ${esc(x.adset_name)}</div></td>
      <td data-v="${esc(a.name)}"><a class="acct" href="/ads/a/${esc(a.id)}?${r.qs}">${esc(a.name)}</a></td>
      <td class="small ${bad ? 'bad' : 'muted'}">${esc((st?.effective_status ?? 'archived').replace(/_/g, ' ').toLowerCase())}</td>
      <td class="num" data-v="${x.spend}">${usd(x.spend)}</td><td class="num" data-v="${x.impressions}">${x.impressions.toLocaleString('en-US')}</td>
      <td class="num" data-v="${v(x.impressions ? (x.spend / x.impressions) * 1000 : null)}">${x.impressions ? usd2((x.spend / x.impressions) * 1000) : '—'}</td>
      <td class="num" data-v="${v(x.impressions ? x.clicks / x.impressions : null)}">${pct(x.clicks, x.impressions)}</td>
      <td class="num" data-v="${v(x.clicks ? x.spend / x.clicks : null)}">${x.clicks ? usd2(x.spend / x.clicks) : '—'}</td>
      <td class="num" data-v="${results}">${results} <span class="small muted">${esc(label.toLowerCase())}${results === 1 ? '' : 's'}</span></td>
      <td class="num" data-v="${v(cpr)}">${usd2(cpr)}</td><td class="num ${rc}" data-v="${v(ratio)}">${ratio == null ? '—' : ratio.toFixed(2) + 'x'}</td>
      <td class="num" data-v="${v(hook)}">${hook == null ? '—' : (hook * 100).toFixed(1) + '%'}</td><td class="num" data-v="${v(hold)}">${hold == null ? '—' : (hold * 100).toFixed(1) + '%'}</td></tr>`;
  }).join('');
  const th = (l: string, num = true, sort = true) => `<th class="${num ? 'num' : ''}${sort ? ' sortable' : ''}">${l}</th>`;
  return `<p class="muted small">${rows.length} ads with spend across ${list.filter(l => l.stats.some(x => x.spend > 0)).length} accounts. Click a column to sort. "vs avg" = the ad's cost per result ÷ its account's 30-day average.</p>
<div class="card tablewrap"><table class="sticky adtable sortable-table"><thead><tr><th class="first">Ad</th>${th('Account', false)}${th('Status', false, false)}${th('Spend')}${th('Impr.')}${th('CPM')}${th('CTR')}${th('CPC')}${th('Results')}${th('Cost each')}${th('vs avg')}${th('Hook')}${th('Hold')}</tr></thead><tbody>${body}</tbody></table></div>`;
}

// The ad table for one account (client page and the ▸ rows on /ads).
export function adTableFor(a: AccountRow, days: Day[], stats: AdStatRow[], ads: AdRow[], note: string) {
  const { day: today } = localNow(a.timezone);
  const type = resultType(a, days.filter(d => d.day >= addDays(today, -35)));
  const label = a.result_label ?? (type ? RESULT_LABELS[type] : null) ?? 'Result';
  return `<div class="small muted" style="margin-bottom:6px">${esc(note)}</div><div class="scroll">${adTable(stats, ads, type, baseline(days, today, type).cpr, label)}</div>`;
}

// ---- one client: /ads/a/<act_id> ----

export interface AdStatRow { ad_id: string; ad_name: string; adset_name: string; campaign_name: string; spend: number; impressions: number; reach: number; clicks: number; actions: string | null; video_3s: number; thruplay: number }

// Every ad's own numbers, sorted by spend, with a total row. Status comes from the ads list.
function adTable(stats: AdStatRow[], ads: AdRow[], type: string | null, baseCpr: number | null, label: string) {
  if (!stats.length) return '<div class="muted">No ad numbers for this period yet.</div>';
  const status = new Map(ads.map(x => [x.ad_id, x]));
  const pct = (a: number, b: number, d = 2) => (b ? ((a / b) * 100).toFixed(d) + '%' : '—');
  const total = stats.reduce((t, x) => t + x.spend, 0);
  const row = (x: { name: string; sub: string; st?: AdRow; spend: number; impressions: number; reach: number; clicks: number; results: number; v3: number; tp: number }, isTotal = false) => {
    const cpr = x.results ? x.spend / x.results : null;
    const rc = cpr != null && baseCpr ? (cpr >= baseCpr * 1.5 ? 'bad' : cpr <= baseCpr * 0.8 ? 'good' : '') : '';
    const bad = x.st && (x.st.effective_status === 'DISAPPROVED' || x.st.effective_status === 'WITH_ISSUES');
    return `<tr${isTotal ? ' class="total"' : ''}><td class="adname">${isTotal ? '<b>All ads</b>' : esc(x.name)}<div class="small muted">${esc(x.sub)}</div>${x.st?.review ? `<div class="small bad">${esc(x.st.review)}</div>` : ''}</td>
      <td class="${bad ? 'bad' : 'muted'} small">${isTotal ? '' : esc((x.st?.effective_status ?? 'archived').replace(/_/g, ' ').toLowerCase())}</td>
      <td class="num">${usd(x.spend)}</td><td class="num">${isTotal ? '' : pct(x.spend, total, 0)}</td>
      <td class="num">${x.impressions.toLocaleString('en-US')}</td><td class="num">${x.impressions ? usd2((x.spend / x.impressions) * 1000) : '—'}</td>
      <td class="num">${x.reach && x.impressions ? (x.impressions / x.reach).toFixed(2) : '—'}</td>
      <td class="num">${x.clicks.toLocaleString('en-US')}</td><td class="num">${pct(x.clicks, x.impressions)}</td><td class="num">${x.clicks ? usd2(x.spend / x.clicks) : '—'}</td>
      <td class="num">${x.results}</td><td class="num ${rc}">${usd2(cpr)}</td>
      <td class="num">${x.v3 ? pct(x.v3, x.impressions, 1) : '—'}</td><td class="num">${x.v3 ? pct(x.tp, x.v3, 1) : '—'}</td></tr>`;
  };
  const res = (x: AdStatRow) => (type && x.actions ? resultCount(JSON.parse(x.actions), type) : 0);
  const sorted = [...stats].sort((p, q) => q.spend - p.spend);
  const sum = sorted.reduce((t, x) => ({ spend: t.spend + x.spend, impressions: t.impressions + x.impressions, reach: 0, clicks: t.clicks + x.clicks, results: t.results + res(x), v3: t.v3 + x.video_3s, tp: t.tp + x.thruplay }),
    { spend: 0, impressions: 0, reach: 0, clicks: 0, results: 0, v3: 0, tp: 0 });
  return `<table class="adtable"><tr><th>Ad</th><th>Status</th><th class="num">Spend</th><th class="num">Share</th><th class="num">Impr.</th><th class="num">CPM</th><th class="num">Freq.</th>
    <th class="num">Link clicks</th><th class="num">CTR</th><th class="num">CPC</th><th class="num">${esc(label)}s</th><th class="num">Cost each</th><th class="num">Hook</th><th class="num">Hold</th></tr>
    ${row({ name: '', sub: `${sorted.length} ads with delivery`, ...sum }, true)}
    ${sorted.map(x => row({ name: x.ad_name, sub: `${x.campaign_name} › ${x.adset_name}`, st: status.get(x.ad_id), spend: x.spend, impressions: x.impressions, reach: x.reach, clicks: x.clicks, results: res(x), v3: x.video_3s, tp: x.thruplay })).join('')}</table>`;
}

export interface AdRow { ad_id: string; name: string; effective_status: string; review: string | null; spend_7d: number }

function dayChart(rows: { day: string; spend: number; results: number }[]) {
  if (!rows.length) return '<div class="muted">No daily numbers yet.</div>';
  const W = 760, H = 200, padL = 44, padB = 22, maxS = Math.max(...rows.map(r => r.spend), 1), maxR = Math.max(...rows.map(r => r.results), 1);
  const bw = (W - padL) / rows.length;
  const bars = rows.map((r, i) => { const h = (r.spend / maxS) * (H - padB - 8);
    return `<rect x="${(padL + i * bw + bw * 0.15).toFixed(1)}" y="${(H - padB - h).toFixed(1)}" width="${(bw * 0.7).toFixed(1)}" height="${h.toFixed(1)}" fill="var(--bar)"><title>${r.day}: ${usd(r.spend)} spend, ${r.results} results</title></rect>`; }).join('');
  const pts = rows.map((r, i) => `${(padL + i * bw + bw / 2).toFixed(1)},${(H - padB - (r.results / maxR) * (H - padB - 8)).toFixed(1)}`).join(' ');
  const step = Math.max(1, Math.ceil(rows.length / 12));
  const labels = rows.map((r, i) => i % step === 0 || i === rows.length - 1 ? `<text x="${(padL + i * bw + bw / 2).toFixed(1)}" y="${H - 6}" font-size="10" text-anchor="middle" fill="var(--muted)">${r.day.slice(5)}</text>` : '').join('');
  return `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Daily spend and results">
    <text x="0" y="12" font-size="10" fill="var(--muted)">${usd(maxS)}</text>${bars}
    <polyline points="${pts}" fill="none" stroke="var(--bar2)" stroke-width="2"/>${labels}</svg>
    <div class="legend small muted"><span><b style="background:var(--bar)"></b>Spend</span> <span><b style="background:var(--bar2)"></b>Results (max ${maxR})</span></div>`;
}

export function accountPage(o: { a: AccountRow & { ads_synced_at?: string | null }; days: Day[]; alerts: AlertRow[]; ads: AdRow[]; stats: AdStatRow[]; statsNote: string; range: Range; who: string; owner: boolean }) {
  const { a, days, range: R } = o;
  const s = accountStats(a, days, R);
  const type = s.type, label = a.result_label ?? (type ? RESULT_LABELS[type] : null) ?? 'Result';
  const { day: today } = localNow(a.timezone);
  const r = s.ratio, rc = r == null ? '' : r >= 1.5 ? 'bad' : r <= 0.8 ? 'good' : '';
  const tile = (k: string, v: string, n = '', cls = '') => `<div class="tile"><div class="k">${k}</div><div class="v ${cls}">${v}</div><div class="n">${n}</div></div>`;

  const live = o.alerts.filter(x => x.status === 'open' || x.status === 'snoozed');
  const past = o.alerts.filter(x => x.status !== 'open' && x.status !== 'snoozed').slice(0, 15);
  const card = (x: AlertRow) => `<div class="acard ${x.status} ${esc(x.severity)}"><div class="ahead"><span class="sev ${esc(x.severity)}">${x.severity === 'urgent' ? 'Urgent' : x.severity === 'today' ? 'Today' : 'Digest'}</span>${esc(x.title)}</div>
    <div>${esc(x.detail)}</div><div class="do"><b>Do this:</b> ${esc(x.action)}</div>
    <div class="abtns"><button data-a="${x.id}" data-do="fixed">Fixed</button><button data-a="${x.id}" data-do="snooze">Snooze 1 day</button></div></div>`;

  const daily = Array.from({ length: Math.min(rangeDays(R), 400) }, (_, i) => addDays(R.to, i - Math.min(rangeDays(R), 400) + 1)).map(day => {
    const d = days.find(x => x.day === day);
    const res = d && type ? sumDays([d], day, day, type).results : 0;
    const spend = day === today && a.today_day === today ? a.today_spend ?? 0 : d?.spend ?? 0;
    return { day, spend, clicks: d?.clicks ?? 0, impressions: d?.impressions ?? 0, results: res };
  });
  const dayRows = [...daily].reverse().map(d => `<tr><td>${d.day}</td><td class="num">${usd(d.spend)}</td><td class="num">${d.impressions.toLocaleString('en-US')}</td><td class="num">${d.clicks.toLocaleString('en-US')}</td>
    <td class="num">${d.impressions ? ((d.clicks / d.impressions) * 100).toFixed(2) + '%' : '—'}</td><td class="num">${d.results}</td><td class="num">${d.results ? usd2(d.spend / d.results) : '—'}</td></tr>`).join('');

  const adsHtml = adTable(o.stats, o.ads, type, s.base.cpr, label);
  const adsManager = `https://adsmanager.facebook.com/adsmanager/manage/campaigns?act=${a.id.replace('act_', '')}`;

  return page(a.name, `<style>${ADS_CSS}</style>
<div class="sub"><a href="/ads?${R.qs}">← All accounts</a></div>
<div class="top"><div><h1><span class="dot ${a.status != null && a.status !== 1 ? 'bad' : live.some(x => x.status === 'open' && x.severity === 'urgent') ? 'bad' : live.length ? 'warn' : 'good'}"></span>${esc(a.name)}</h1>
<div class="sub">${a.managed ? 'Managed' : 'Watch only'} · ${esc(STATUS[a.status ?? 1] ?? 'Status ' + a.status)} · ${esc(a.business ?? '')} · ${esc(a.timezone ?? '')} · main result: ${esc(label)} · <a href="${adsManager}" target="_blank" rel="noopener">Open in Ads Manager ↗</a></div></div>
${o.owner ? `<button data-acct="${esc(a.id)}" data-managed="${a.managed ? 0 : 1}">${a.managed ? 'Make watch-only' : 'Manage'}</button>` : ''}</div>

<h2>Numbers · ${esc(R.label)}</h2>
${picker(R, `/ads/a/${a.id}`)}
<div class="tiles" style="margin-top:12px">
${tile('Spend', usd(s.cur.spend), `${change(s.cur.spend, s.prev.spend)} vs the ${rangeDays(R)} days before`)}
${tile(`${esc(label)}s`, String(s.cur.results), s.prev.results ? `${change(s.cur.results, s.prev.results)} (was ${s.prev.results})` : '')}
${tile(`Cost per ${esc(label.toLowerCase())}`, usd2(s.cur.cpr), `30-day avg ${usd2(s.base.cpr)}`)}${tile('vs its own average', r == null ? '—' : r.toFixed(2) + 'x', r == null ? 'not enough results' : r >= 1.5 ? 'costing more than usual' : r <= 0.8 ? 'cheaper than usual' : 'about normal', rc)}
${tile('Today so far', usd(s.today))}${tile('This month', usd(s.mtd), s.projected != null ? `on pace for ${usd(s.projected)}` : '')}
${a.spend_cap ? tile('Spend cap left', usd(Math.max(0, a.spend_cap - (a.amount_spent ?? 0))), `cap ${usd(a.spend_cap)}`) : ''}</div>
${s.partial ? '<p class="warn small">History for this account only starts partway into this range so far; older days fill in over the next few hours.</p>' : ''}

<h2>Needs attention (${live.length})</h2><div class="acards">${live.length ? live.map(card).join('') : '<div class="card muted">Nothing open for this account.</div>'}</div>

<h2>Daily · ${esc(R.label)}</h2><div class="card">${dayChart(daily)}</div>

<div class="top" style="margin-top:32px"><h2 style="margin:0">Every ad · ${esc(R.label)}</h2>
<button id="refresh" data-id="${esc(a.id)}">Refresh from Meta</button></div>
<div class="sub" style="margin-bottom:10px">${esc(o.statsNote)} · cost per ${esc(label.toLowerCase())} is red at 1.5x+ the account's 30-day average, green at 0.8x or less · hook = 3-second views ÷ impressions, hold = ThruPlays ÷ 3-second views (video only)</div>
<div class="card scroll">${adsHtml}</div>

<h2>Day by day · ${esc(R.label)}</h2>
<div class="card scroll"><table><tr><th>Day</th><th class="num">Spend</th><th class="num">Impressions</th><th class="num">Link clicks</th><th class="num">CTR</th><th class="num">${esc(label)}s</th><th class="num">Cost each</th></tr>${dayRows}</table></div>

${past.length ? `<h2>Past alerts</h2><div class="card scroll"><table><tr><th>Opened</th><th>Alert</th><th>How it ended</th></tr>${past.map(x => `<tr><td>${esc(x.opened_at.slice(0, 10))}</td><td>${esc(x.title)}<div class="small muted">${esc(x.detail)}</div></td><td>${x.status === 'closed' ? 'Cleared by itself' : esc(x.status)}${x.closed_by && x.closed_by !== 'cleared' ? ' · ' + esc(x.closed_by) : ''}</td></tr>`).join('')}</table></div>` : ''}
${ADS_JS}`);
}
