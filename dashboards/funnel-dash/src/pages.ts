// Server-rendered dashboard pages (spec Part 1: money → funnel → bottleneck → model → report).
import type { EngineOutput, Window } from './engine/types.ts';
import { planForTarget, inputsFromCounts } from './engine/model.ts';
import { actualLevers } from './engine/whatif.ts';
import type { FunnelConfig } from './engine/types.ts';

export interface MonthRow { m: string; spend: number; cash_new: number; cash_repeat: number; cash_other: number }
export interface IngestRow { source: string; run_at: string; ok: number; rows: number; warnings: string | null }

export const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
const usd = (x: number | null | undefined) => (x == null || !isFinite(x) ? '—' : `$${Math.round(x).toLocaleString('en-US')}`);
const pct = (x: number | null | undefined) => (x == null ? '—' : `${(x * 100).toFixed(1)}%`);
const roas = (x: number | null | undefined) => (x == null ? '—' : `${x.toFixed(2)}x`);
const monthName = (m: string) => new Date(`${m}-15`).toLocaleString('en-US', { month: 'short' }) +
  (m === new Date().toISOString().slice(0, 7) ? ' (MTD)' : '');

const CSS = `
:root{--bg:#f7f6f3;--card:#fff;--ink:#1d1d1b;--muted:#6b6a66;--line:#e4e2dc;--good:#1f7a4d;--bad:#b4372f;--warn:#a86b00;--accent:#2b4c7e;--bar:#c9d6ea;--bar2:#2b4c7e;--bar3:#8fb39a}
@media (prefers-color-scheme:dark){:root{--bg:#141413;--card:#1e1e1c;--ink:#ecebe7;--muted:#a3a29c;--line:#33322f;--good:#5cc28e;--bad:#e8776d;--warn:#e0a83a;--accent:#8fb0e3;--bar:#3a4a63;--bar2:#8fb0e3;--bar3:#5f8f6e}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:15px/1.45 -apple-system,BlinkMacSystemFont,"Segoe UI",Inter,sans-serif}
main{max-width:1080px;margin:0 auto;padding:24px 16px 64px}a{color:var(--accent)}
h1{font-size:24px;margin:0}h2{font-size:13px;letter-spacing:.06em;text-transform:uppercase;color:var(--muted);margin:32px 0 10px}
.sub{color:var(--muted);font-size:13px;margin-top:4px}.pill{display:inline-block;padding:2px 10px;border-radius:99px;font-size:12px;font-weight:600;border:1px solid currentColor;margin-left:8px;vertical-align:middle}
.good{color:var(--good)}.bad{color:var(--bad)}.warn{color:var(--warn)}
.tiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px}
.tile{background:var(--card);border:1px solid var(--line);border-radius:10px;padding:12px 14px}.tile .k{font-size:12px;color:var(--muted)}.tile .v{font-size:22px;font-weight:650;margin-top:2px}.tile .n{font-size:12px;color:var(--muted)}
.card{background:var(--card);border:1px solid var(--line);border-radius:10px;padding:16px}
table{width:100%;border-collapse:collapse;font-size:14px}th,td{text-align:left;padding:8px 6px;border-bottom:1px solid var(--line);vertical-align:middle}th{font-size:12px;color:var(--muted);font-weight:600}
td.num{text-align:right;font-variant-numeric:tabular-nums}.dev{display:flex;align-items:center;gap:8px}.dev i{display:block;height:8px;border-radius:4px;background:var(--bar)}.dev i.over{background:var(--bad)}
.grid2{display:grid;grid-template-columns:1fr 1fr;gap:12px}@media(max-width:720px){.grid2{grid-template-columns:1fr}table{font-size:13px}}
.big{font-size:20px;font-weight:650;margin:0 0 6px}ul{margin:6px 0 0;padding-left:18px}li{margin:3px 0}
.report{white-space:pre-wrap;font-size:14px;background:var(--bg);border:1px solid var(--line);border-radius:8px;padding:12px}
form input{font:inherit;padding:6px 8px;border:1px solid var(--line);border-radius:6px;background:var(--card);color:var(--ink);width:140px}form button{font:inherit;padding:6px 12px;border-radius:6px;border:1px solid var(--accent);background:var(--accent);color:#fff;cursor:pointer}
.scroll{overflow-x:auto}
.wi{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:12px}@media(max-width:820px){.wi{grid-template-columns:1fr}}
.lever{display:grid;grid-template-columns:120px 1fr 92px;gap:10px;align-items:center;margin:8px 0;font-size:14px}.lever input[type=range]{width:100%}.lever input[type=number]{width:92px}
.lever .was{grid-column:2/4;font-size:12px;color:var(--muted);margin-top:-6px}
.btns{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:6px}.btns button{background:var(--card);color:var(--accent);border:1px solid var(--accent)}
.up{color:var(--good)}.down{color:var(--bad)}
.range{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-top:14px}.chip{padding:4px 10px;border:1px solid var(--line);border-radius:6px;text-decoration:none;font-size:14px;background:var(--card)}
.chip.on{background:var(--accent);color:#fff;border-color:var(--accent)}.custom{display:flex;gap:6px;align-items:center;font-size:14px}.custom input{width:auto}.legend span{display:inline-flex;align-items:center;gap:6px;margin-right:14px;font-size:12px;color:var(--muted)}.legend b{width:10px;height:10px;border-radius:2px;display:inline-block}
`;

export const page = (title: string, body: string) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title><style>${CSS}</style></head><body><main>${body}</main></body></html>`;

export function indexPage(funnels: { id: string; client: string; name: string; verdict?: string; roas?: number | null }[], who: string, label: string, owner = false) {
  const rows = funnels.map(f => `<tr><td><a href="/f/${esc(f.id)}">${esc(f.client)}</a></td><td>${esc(f.name)}</td><td class="num">${roas(f.roas)}</td><td>${esc(f.verdict ?? '')}</td></tr>`).join('');
  return page('Funnel dashboards', `<h1>Funnel dashboards</h1><div class="sub">Signed in as ${esc(who)} · <a href="/daily">Daily</a> · <a href="/ads">Ads</a></div>
  <h2>Funnels</h2><div class="card scroll"><table><tr><th>Client</th><th>Funnel</th><th class="num">Cash ROAS (${esc(label)})</th><th>Verdict</th></tr>${rows}</table></div>`);
}

function monthChart(months: MonthRow[]) {
  if (!months.length) return '<div class="sub">No monthly data yet.</div>';
  const W = 640, H = 220, pad = 36, max = Math.max(...months.map(m => Math.max(m.spend, m.cash_new + m.cash_repeat + m.cash_other))) * 1.1 || 1;
  const bw = (W - pad * 2) / months.length, y = (v: number) => H - 24 - (v / max) * (H - 48);
  const bars = months.map((m, i) => {
    const x = pad + i * bw, w = bw * 0.32;
    const cashTop = y(m.cash_new + m.cash_repeat + m.cash_other), newTop = y(m.cash_new);
    return `<rect x="${x + bw * 0.14}" y="${y(m.spend)}" width="${w}" height="${H - 24 - y(m.spend)}" fill="var(--bar)"><title>Spend ${usd(m.spend)}</title></rect>
      <rect x="${x + bw * 0.5}" y="${newTop}" width="${w}" height="${H - 24 - newTop}" fill="var(--bar2)"><title>New cash ${usd(m.cash_new)}</title></rect>
      <rect x="${x + bw * 0.5}" y="${cashTop}" width="${w}" height="${newTop - cashTop}" fill="var(--bar3)"><title>Repeat + other ${usd(m.cash_repeat + m.cash_other)}</title></rect>
      <text x="${x + bw / 2}" y="${H - 6}" text-anchor="middle" font-size="12" fill="var(--muted)">${monthName(m.m)}</text>
      <text x="${x + bw * 0.5 + w / 2}" y="${cashTop - 4}" text-anchor="middle" font-size="11" fill="var(--ink)">${m.spend ? roas((m.cash_new) / m.spend) : ''}</text>`;
  }).join('');
  return `<div class="legend"><span><b style="background:var(--bar)"></b>Meta spend</span><span><b style="background:var(--bar2)"></b>New cash</span><span><b style="background:var(--bar3)"></b>Repeat clients + other</span><span>label = new-cash ROAS</span></div>
  <svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Spend and cash by month">${bars}</svg>`;
}

type Run = EngineOutput & { window: Window };

// Last month next to the month before: the numbers Drew builds from.
function compareTable(cur: Run, prev: Run, label: string, prevLabel: string) {
  const row = (r: Run) => { const c = r.window.counts; const div = (a?: number, b?: number) => (a != null && b ? a / b : null);
    return { spend: c.spend, cash: c.cash_collected, roas: r.money_check.cash_roas_30d, blended: r.money_check.blended_roas,
      booked: c.bookings ?? 0, show: div(c.shows_1, c.bookings), close: div(c.closes, c.shows_1), closes: c.closes,
      cps: div(c.cash_collected, c.closes), cpm: div(c.spend, c.impressions / 1000), ctr: div(c.unique_clicks, c.unique_impressions ?? c.impressions),
      cpc: div(c.spend, c.bookings), cal: r.capacity?.utilization ?? null }; };
  const a = row(cur), b = row(prev);
  const lines: [string, keyof typeof a, (x: number | null) => string, boolean][] = [
    ['Meta spend', 'spend', usd, true], ['New cash', 'cash', usd, true], ['Cash ROAS', 'roas', roas, true], ['Blended ROAS', 'blended', roas, true],
    ['Booked calls', 'booked', x => (x == null ? '—' : String(Math.round(x))), true], ['Cost per booked call', 'cpc', usd, false],
    ['Show rate', 'show', pct, true], ['Close rate', 'close', pct, true], ['Closes (GHL)', 'closes', x => (x == null ? '—' : String(x)), true],
    ['Cash per sale', 'cps', usd, true], ['CPM', 'cpm', usd, false], ['Unique CTR', 'ctr', pct, true], ['Closer calendar', 'cal', pct, false]];
  const rows = lines.map(([label, k, f, upGood]) => {
    const x = a[k], y = b[k];
    const ch = x != null && y != null && y !== 0 ? x / y - 1 : null;
    const cls = ch == null || Math.abs(ch) < 0.005 ? '' : (ch > 0) === upGood ? 'up' : 'down';
    return `<tr><td>${label}</td><td class="num">${f(y)}</td><td class="num">${f(x)}</td><td class="num ${cls}">${ch == null ? '' : `${ch > 0 ? '+' : ''}${(ch * 100).toFixed(0)}%`}</td></tr>`;
  }).join('');
  return `<div class="card scroll"><table><tr><th></th><th class="num">${esc(prevLabel)}</th><th class="num">${esc(label)}</th><th class="num">Change</th></tr>${rows}</table></div>`;
}

interface PeriodInfo { key: string; qs: string; label: string; prevLabel: string; start: string; end: string }

const PRESETS: [string, string][] = [['all', 'All time'], ['last_month', 'Last month'], ['month_before', 'Month before'], ['this_month', 'This month'], ['30d', 'Last 30 days'], ['90d', 'Last 90 days']];
function rangePicker(p: PeriodInfo) {
  const chip = (key: string, label: string) => `<a href="?range=${key}" class="chip${p.key === key ? ' on' : ''}">${label}</a>`;
  return `<div class="range">${PRESETS.map(([k, l]) => chip(k, l)).join('')}
    <form method="get" class="custom"><input type="date" name="from" value="${esc(p.start)}" aria-label="From"> → <input type="date" name="to" value="${esc(p.end)}" aria-label="To"> <button>Apply</button></form></div>`;
}
const hidden = (qs: string) => [...new URLSearchParams(qs)].map(([k, v]) => `<input type="hidden" name="${esc(k)}" value="${esc(v)}">`).join('');

export function funnelPage(o: { id: string; client: string; name: string; cfg: FunnelConfig; w: Window; out: EngineOutput; months: MonthRow[]; ingest: IngestRow[]; target: number; who: string;
  period: PeriodInfo; prev: Run | null }) {
  const { out, w, cfg } = o, c = w.counts, mc = out.money_check, m = out.model_snapshot;
  const verdictClass = mc.verdict === 'SCALE' ? 'good' : mc.verdict === 'DIAGNOSE' ? 'warn' : 'bad';
  const other = (c.cash_repeat ?? 0) + (c.cash_other ?? 0);
  const tiles = [
    ['Meta spend', usd(c.spend), `${w.start} → ${w.end}`],
    ['New cash', usd(c.cash_collected), `${c.closes} closes in GHL`],
    ['Cash ROAS', roas(mc.cash_roas_30d), `scale line 3.00x${mc.prev_cash_roas != null ? ` · before ${roas(mc.prev_cash_roas)}` : ''}`],
    ['Blended ROAS', roas(mc.blended_roas), `incl. ${usd(other)} repeat/other`],
    ['Break-even ROAS', roas(m?.min_tolerable_roas), 'after overhead + creator costs'],
    ['Net profit (model)', usd(m?.net_profit), `overhead ${usd(cfg.fixed_costs + cfg.team_costs)} (funnel's share) + ${usd(cfg.commission_per_sale ?? 0)} creators per sale`],
    ...(out.capacity ? [['Closer calendar', pct(out.capacity.utilization), `${Math.round(out.capacity.booked)} booked of ${Math.round(out.capacity.slots)} slots`]] : []),
  ].map(([k, v, n]) => `<div class="tile"><div class="k">${k}</div><div class="v">${v}</div><div class="n">${n}</div></div>`).join('');

  const statRows = out.stat_table.map(s => {
    const fmt = (x: number | null) => (s.kind === 'cost' ? usd(x) : s.stat.includes('cash') ? usd(x) : pct(x));
    const dev = s.deviation == null ? '' : `<div class="dev"><i class="${s.deviation > 1 ? 'over' : ''}" style="width:${Math.min(120, s.deviation * 40)}px"></i>${s.deviation.toFixed(2)}x</div>`;
    const mark = s.in_range == null ? '' : s.in_range ? '<span class="good">in range</span>' : '<span class="bad">below normal</span>';
    return `<tr${out.bottleneck?.stat === s.stat ? ' style="font-weight:650"' : ''}><td>${esc(s.label)}</td><td class="num">${fmt(s.actual)}</td><td>${esc(s.normal_text)}</td><td>${dev}</td><td>${s.ranked ? mark : '<span class="sub">shown only</span>'}</td></tr>`;
  }).join('');

  const d = out.diagnosis;
  const diag = d ? `<p class="big">${esc(d.pattern)}</p>
    ${out.bottleneck ? `<div class="sub">${esc(out.bottleneck.why)}</div>` : ''}
    <p><b>Do this:</b> ${esc(d.first_action)}<br><b>Done when:</b> ${esc(d.done_when)}</p>
    ${out.sub_stat_dig.length ? `<div class="sub">If it doesn't move, dig into:</div><ul>${out.sub_stat_dig.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}` :
    `<p class="big">${esc(mc.verdict.replace('_', ' '))}</p><ul>${mc.reasons.map(r => `<li>${esc(r)}</li>`).join('')}</ul>`;
  const alerts = out.alerts.length ? `<ul>${out.alerts.map(a => `<li class="warn">${esc(a)}</li>`).join('')}</ul>` : '<div class="sub">No alerts.</div>';

  const inputs = inputsFromCounts(cfg.funnel_type, c, cfg);
  const plan = inputs ? planForTarget(inputs, o.target, cfg.call_slots_30d) : null;
  const sens = m ? m.sensitivity.map(s => `<tr><td>${esc(s.stat.replace(/_/g, ' '))} ${s.stat === 'cost_per_call' ? '−' : '+'}10%</td><td class="num">${usd(s.profit_delta)}</td></tr>`).join('') : '';
  const model = m ? `<div class="grid2">
    <div class="card"><b>What a 10% lift is worth</b><table>${sens}</table>
      <div class="sub">Break-even cost per booked call: ${usd(m.breakeven_cost_per_call)} (now ${usd(inputs?.cost_per_qualified_call)})</div></div>
    <div class="card"><b>Hit a cash target</b> <form method="get">${hidden(o.period.qs)}<input name="target" type="number" step="1000" value="${o.target}"> <button>Plan</button></form>
      ${plan ? `<table><tr><td>Closes needed</td><td class="num">${Math.ceil(plan.closes)}</td></tr><tr><td>Calls that show</td><td class="num">${Math.ceil(plan.shows)}</td></tr><tr><td>Booked calls</td><td class="num">${Math.ceil(plan.bookings)}</td></tr><tr><td>Meta spend</td><td class="num">${usd(plan.spend)}</td></tr>${plan.closers ? `<tr><td>Closers needed</td><td class="num">${plan.closers}</td></tr>` : ''}</table><div class="sub">At these rates (${esc(o.period.label)}): ${pct(inputs!.show_rate_1)} show, ${pct(inputs!.close_rate)} close, ${usd(inputs!.cash_collected_per_sale)} per sale.</div>` : ''}</div></div>` :
    '<div class="sub">The model needs bookings, shows and closes in the window.</div>';

  const health = o.ingest.map(r => {
    let warn = '';
    try { const x = JSON.parse(r.warnings ?? '{}'); warn = typeof x === 'string' ? x : Object.entries(x).filter(([, v]) => v).map(([k, v]) => `${k.replace(/_/g, ' ')}: ${v}`).join(' · '); } catch { warn = r.warnings ?? ''; }
    return `<tr><td>${esc(r.source)}</td><td>${esc(r.run_at.slice(0, 16).replace('T', ' '))} UTC</td><td>${r.ok ? '<span class="good">ok</span>' : '<span class="bad">failed</span>'}</td><td>${esc(warn)}</td></tr>`;
  }).join('');

  return page(`${o.client}: ${o.name}`, `<div class="sub"><a href="/">All funnels</a> · signed in as ${esc(o.who)}</div>
  <h1>${esc(o.client)} <span class="sub" style="font-size:16px">${esc(o.name)}</span><span class="pill ${verdictClass}">${esc(mc.verdict.replace('_', ' '))}</span></h1>
  <div class="sub">${esc(cfg.funnel_type.replace(/_/g, ' '))} · ${esc(cfg.traffic)} traffic${out.calendar.note ? ` · ${esc(out.calendar.note)}` : ''}</div>
  ${rangePicker(o.period)}
  ${o.prev ? `<h2>${esc(o.period.label)} vs ${esc(o.period.prevLabel)}</h2>${compareTable({ ...out, window: w }, o.prev, o.period.label, o.period.prevLabel)}` : ''}
  <h2>Money · ${esc(o.period.label)}</h2><div class="tiles">${tiles}</div>
  <h2>What if · starting from ${esc(o.period.label)}</h2>${whatIfSection(o)}
  <h2>By month</h2><div class="card">${monthChart(o.months)}</div>
  <h2>The one fix</h2><div class="card">${diag}<div style="margin-top:10px">${alerts}</div></div>
  <h2>Funnel vs normal</h2><div class="card scroll"><table><tr><th>Stat</th><th class="num">Actual</th><th>Normal</th><th>Off by</th><th></th></tr>${statRows}</table>
    <div class="sub" style="margin-top:8px">Economics: ${esc(out.economics.note)}</div></div>
  <h2>Model</h2>${model}
  <h2>Weekly report draft</h2><div class="report">${esc(out.client_message)}</div>
  <h2>Data health</h2><div class="card scroll"><table><tr><th>Source</th><th>Last pull</th><th></th><th>Notes</th></tr>${health}</table></div>`);
}

// Sliders start at this window's real numbers; every change re-runs the engine on the server.
function whatIfSection(o: { id: string; cfg: FunnelConfig; w: Window; out: EngineOutput; period: PeriodInfo }) {
  if (!['one_call_close', 'dm_funnel'].includes(o.cfg.funnel_type))
    return '<div class="card sub">What-if is built for call funnels so far.</div>';
  const a = actualLevers(o.cfg, o.w);
  const normal = (k: string) => o.out.stat_table.find(s => s.stat === k)?.normal ?? null;
  // [key, label, unit, min, max, step, actual, normal]
  const levers: [string, string, 'usd' | 'pct', number, number, number, number, number | null][] = [
    ['spend', 'Meta spend (period)', 'usd', 0, Math.max(10000, Math.ceil(a.spend * 3 / 1000) * 1000), 500, a.spend, null],
    ['cpm', 'CPM', 'usd', 10, 300, 1, a.cpm, normal('cpm')],
    ['ctr', 'Unique CTR', 'pct', 0.002, 0.05, 0.001, a.ctr, normal('ctr')],
    ['click_to_booking', 'Clicks → booking', 'pct', 0.005, 0.15, 0.001, a.click_to_booking, normal('click_to_booking')],
    ['show_rate', 'Show rate', 'pct', 0.1, 0.95, 0.01, a.show_rate, normal('show_rate_1')],
    ['close_rate', 'Close rate', 'pct', 0.05, 0.7, 0.01, a.close_rate, normal('close_rate')],
    ['cash_per_sale', 'Cash per sale', 'usd', 500, 15000, 50, a.cash_per_sale, null],
    ['team_costs', 'Team cost (period)', 'usd', 0, Math.max(30000, a.team_costs * 2), 500, a.team_costs, null],
  ];
  const shown = (u: string, v: number) => (u === 'pct' ? +(v * 100).toFixed(1) : Math.round(v));
  const rows = levers.map(([k, label, u, min, max, step, v, n]) => `<div class="lever"><label for="wi-${k}">${label}</label>
    <input type="range" id="wi-${k}" data-k="${k}" data-u="${u}" min="${Math.min(min, v)}" max="${Math.max(max, v)}" step="any" value="${v}">
    <input type="number" data-for="wi-${k}" step="${u === 'pct' ? 0.1 : step}" value="${shown(u, v)}">
    <div class="was">now ${u === 'pct' ? pct(v) : usd(v)}${n != null ? ` · normal ${u === 'pct' ? pct(n) : usd(n)}` : ''}</div></div>`).join('');
  const bottleneckLever: Record<string, string> = { cpm: 'cpm', ctr: 'ctr', click_to_booking: 'click_to_booking', show_rate_1: 'show_rate', close_rate: 'close_rate' };
  const normals = Object.fromEntries(levers.filter(l => l[7] != null).map(l => [l[0], l[7]]));
  const fix = o.out.bottleneck ? bottleneckLever[o.out.bottleneck.stat] : '';
  const data = JSON.stringify({ id: o.id, qs: o.period.qs, actual: a, normals, fix });
  return `<div class="wi"><div class="card">
    <div class="btns"><button type="button" data-preset="reset">Reset to actual</button>
      ${fix ? `<button type="button" data-preset="fix">Fix the bottleneck (${esc(fix.replace(/_/g, ' '))})</button>` : ''}
      <button type="button" data-preset="normal">Everything at normal</button></div>${rows}</div>
    <div class="card"><table id="wi-out"><tr><th></th><th class="num">Now</th><th class="num">What if</th></tr></table>
      <p class="sub" id="wi-note"></p></div></div>
  <script>(() => {
    const D = ${data.replace(/</g, '\\u003c')};
    const R = [...document.querySelectorAll('.lever input[type=range]')];
    const num = r => document.querySelector('[data-for="' + r.id + '"]');
    const fmt = { usd: x => x == null ? '—' : '$' + Math.round(x).toLocaleString('en-US'), x: x => x == null ? '—' : x.toFixed(2) + 'x', n: x => x == null ? '—' : Math.round(x).toLocaleString('en-US'), p: x => x == null ? '—' : Math.round(x * 100) + '%' };
    const LINES = [['Booked calls', 'bookings', 'n'], ['Calls that show', 'shows', 'n'], ['Closes', 'closes', 'n'], ['New cash', 'cash', 'usd'],
      ['Cash ROAS', 'cash_roas', 'x'], ['Net profit', 'net_profit', 'usd'], ['Break-even ROAS', 'breakeven_roas', 'x'],
      ['Closer calendar', 'utilization', 'p'], ['Closers needed', 'closers_needed', 'n']];
    let base = null, t = 0;
    const set = (k, v) => { const r = R.find(r => r.dataset.k === k); if (!r) return; if (+r.max < v) r.max = v; r.value = v; num(r).value = r.dataset.u === 'pct' ? +(v * 100).toFixed(1) : Math.round(v); };
    const levers = () => Object.fromEntries(R.map(r => [r.dataset.k, +r.value]));
    async function get(l) { const q = new URLSearchParams({ ...l, ...Object.fromEntries(new URLSearchParams(D.qs)) }); const r = await fetch('/api/funnels/' + D.id + '/whatif?' + q); return r.json(); }
    function draw(w) {
      const rows = LINES.map(([label, k, f]) => { const a = base[k], b = w[k]; const better = ['breakeven_roas', 'utilization', 'closers_needed'].includes(k) ? b < a : b > a;
        const cls = a == null || b == null || Math.abs(b - a) < 1e-6 ? '' : better ? 'up' : 'down';
        return '<tr><td>' + label + '</td><td class="num">' + fmt[f](a) + '</td><td class="num ' + cls + '">' + fmt[f](b) + '</td></tr>'; }).join('');
      document.getElementById('wi-out').innerHTML = '<tr><th></th><th class="num">Now</th><th class="num">What if</th></tr>' + rows +
        '<tr><td>Verdict</td><td>' + (base.pattern || base.verdict) + '</td><td>' + (w.pattern || w.verdict) + '</td></tr>';
      document.getElementById('wi-note').textContent = w.bottleneck ? 'Next bottleneck: ' + w.bottleneck : (w.verdict === 'SCALE' ? 'Cash ROAS at or above 3x: the engine says scale.' : '');
    }
    const update = () => { clearTimeout(t); t = setTimeout(async () => draw(await get(levers())), 200); };
    R.forEach(r => { r.addEventListener('input', () => { set(r.dataset.k, +r.value); update(); });
      num(r).addEventListener('input', e => { const v = +e.target.value; r.value = r.dataset.u === 'pct' ? v / 100 : v; if (+r.max < +r.value) r.max = r.value; update(); }); });
    document.querySelectorAll('[data-preset]').forEach(b => b.addEventListener('click', () => {
      const p = b.dataset.preset;
      Object.entries(D.actual).forEach(([k, v]) => set(k, v));
      if (p === 'fix' && D.fix) set(D.fix, D.normals[D.fix]);
      if (p === 'normal') Object.entries(D.normals).forEach(([k, n]) => set(k, k === 'cpm' ? Math.min(D.actual[k], n) : Math.max(D.actual[k], n)));
      update();
    }));
    get(D.actual).then(w => { base = w; draw(w); });
  })();</script>`;
}
