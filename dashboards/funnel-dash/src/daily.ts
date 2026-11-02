// /daily · the daily dashboard template, filled from daily_counts.
// One row per day, same columns as the sheet. Booked calls = calls BOOKED that day (bookings_made);
// show and close rates use calls HELD that day (bookings by call date), as everywhere else on the dash.
// VSL play rate / watch time stay blank until a tracked VSL exists (Drew: leave blank for now).
import { esc, page } from './pages.ts';

interface D1Stmt { bind(...v: unknown[]): D1Stmt; all<T>(): Promise<{ results: T[] }> }
interface D1Database { prepare(sql: string): D1Stmt }

export interface DayRow {
  day: string; spend: number; impressions: number; link_clicks: number | null; unique_clicks: number; unique_impressions: number;
  booked: number | null; calls_held: number | null; shows: number | null; closes: number | null; cash: number;
}

export async function loadDaily(db: D1Database, funnel: string, from: string, to: string): Promise<DayRow[]> {
  const r = await db.prepare(`SELECT day, IFNULL(SUM(spend), 0) AS spend, IFNULL(SUM(impressions), 0) AS impressions, SUM(link_clicks) AS link_clicks,
      IFNULL(SUM(unique_clicks), 0) AS unique_clicks, IFNULL(SUM(unique_impressions), 0) AS unique_impressions,
      SUM(bookings_made) AS booked, SUM(bookings) AS calls_held, SUM(shows_1) AS shows, SUM(closes) AS closes, IFNULL(SUM(cash_collected), 0) AS cash
    FROM daily_counts WHERE funnel_id = ? AND day BETWEEN ? AND ? GROUP BY day`).bind(funnel, from, to).all<DayRow>();
  const byDay = new Map(r.results.map(x => [x.day, x]));
  // Every day in the range gets a row, even with nothing recorded.
  const out: DayRow[] = [];
  for (let d = to; d >= from; d = addDays(d, -1))
    out.push(byDay.get(d) ?? { day: d, spend: 0, impressions: 0, link_clicks: null, unique_clicks: 0, unique_impressions: 0, booked: null, calls_held: null, shows: null, closes: null, cash: 0 });
  return out;
}

const addDays = (day: string, n: number) => new Date(Date.parse(day) + n * 86_400_000).toISOString().slice(0, 10);
const div = (a: number | null | undefined, b: number | null | undefined) => (a != null && b ? a / b : null);

// The template's columns, computed. null = no data (shown as a dash / blank cell).
export function metrics(r: Omit<DayRow, 'day'>) {
  const clicks = r.link_clicks ?? null;
  return {
    spend: r.spend,
    cpm: div(r.spend, r.impressions / 1000),
    ctr: div(clicks, r.impressions),
    booked: r.booked,
    booked_of_clicks: div(r.booked, clicks),
    cost_per_booked: div(r.spend, r.booked),
    vsl_play_rate: null as number | null,
    vsl_watch_min: null as number | null,
    show_rate: div(r.shows, r.calls_held),
    close_rate: div(r.closes, r.shows),
    closes: r.closes,
    cash: r.cash,
    cash_per_booked: div(r.cash, r.booked),
    roas: div(r.cash, r.spend),
  };
}

export function totals(rows: DayRow[]): Omit<DayRow, 'day'> {
  const s = (k: keyof DayRow) => rows.reduce((a, r) => a + (Number(r[k]) || 0), 0);
  const any = (k: keyof DayRow) => rows.some(r => r[k] != null);
  return { spend: s('spend'), impressions: s('impressions'), link_clicks: any('link_clicks') ? s('link_clicks') : null, unique_clicks: s('unique_clicks'),
    unique_impressions: s('unique_impressions'), booked: any('booked') ? s('booked') : null, calls_held: any('calls_held') ? s('calls_held') : null,
    shows: any('shows') ? s('shows') : null, closes: any('closes') ? s('closes') : null, cash: s('cash') };
}

const usd = (x: number | null, cents = false) => (x == null || !isFinite(x) ? '—' : `$${x.toLocaleString('en-US', { maximumFractionDigits: cents ? 2 : 0, minimumFractionDigits: cents ? 2 : 0 })}`);
const pct = (x: number | null, dp = 1) => (x == null ? '—' : `${(x * 100).toFixed(dp)}%`);
const num = (x: number | null) => (x == null ? '—' : String(x));
const roasFmt = (x: number | null) => (x == null ? '—' : `${x.toFixed(2)}x`);

// Colours from the template's benchmark row.
type Tone = 'good' | 'warn' | 'bad' | '';
const tone = {
  cpm: (x: number | null): Tone => (x == null ? '' : x <= 80 ? 'good' : 'warn'),
  ctr: (x: number | null): Tone => (x == null ? '' : x >= 0.02 ? 'good' : x >= 0.015 ? 'warn' : 'bad'),
  booked: (x: number | null): Tone => (x == null ? '' : x >= 0.03 ? 'good' : 'warn'),
  show: (x: number | null): Tone => (x == null ? '' : x >= 0.6 ? 'good' : x >= 0.45 ? 'warn' : 'bad'),
  close: (x: number | null): Tone => (x == null ? '' : x >= 0.25 ? 'good' : x >= 0.15 ? 'warn' : 'bad'),
  roas: (x: number | null): Tone => (x == null ? '' : x >= 3 ? 'good' : x >= 1 ? 'warn' : 'bad'),
};

export const HEADERS = ['Date', 'Ad Spend', 'CPM', 'Link CTR %', 'Booked Calls', 'Cost Per Booked Call', 'VSL Play Rate %', 'Avg Watch Time (min)',
  'Call Show Rate %', 'Close Rate %', 'Deals Closed', 'Cash Collected', 'Cash Per Booked Call', 'Cash ROAS'];
export const BENCHMARKS = ['Benchmark', 'input', '$30-80', '2%+ (1.5% floor)', '3-5% of clicks', 'set from your model', 'track daily', 'track daily',
  '~60%', '~25% of shows', 'input', 'input', 'keystone metric', '3:1 = scale line'];

const fmtDate = (d: string) => `${d.slice(5, 7)}/${d.slice(8, 10)}/${d.slice(0, 4)}`;

function cells(m: ReturnType<typeof metrics>) {
  const td = (v: string, t: Tone = '', title = '') => `<td class="num ${t}"${title ? ` title="${esc(title)}"` : ''}>${v}</td>`;
  return [
    td(usd(m.spend)), td(usd(m.cpm, true), tone.cpm(m.cpm)), td(pct(m.ctr, 2), tone.ctr(m.ctr)),
    td(num(m.booked) + (m.booked_of_clicks != null ? `<span class="of">${pct(m.booked_of_clicks)}</span>` : ''), tone.booked(m.booked_of_clicks), 'booked calls ÷ link clicks'),
    td(usd(m.cost_per_booked)), td('<span class="na">—</span>'), td('<span class="na">—</span>'),
    td(pct(m.show_rate, 0), tone.show(m.show_rate)), td(pct(m.close_rate, 0), tone.close(m.close_rate)),
    td(num(m.closes)), td(usd(m.cash)), td(usd(m.cash_per_booked)), td(roasFmt(m.roas), tone.roas(m.roas)),
  ].join('');
}

export interface DailyRange { key: string; from: string; to: string; label: string }

export function resolveDaily(q: URLSearchParams, today: string): DailyRange {
  const isDay = (s: string | null): s is string => !!s && /^\d{4}-\d{2}-\d{2}$/.test(s);
  const from = q.get('from'), to = q.get('to');
  if (isDay(from) && isDay(to) && from <= to) return { key: 'custom', from, to, label: `${fmtDate(from)} – ${fmtDate(to)}` };
  const key = q.get('range') ?? '30d';
  const m = today.slice(0, 7);
  if (key === 'mtd') return { key, from: `${m}-01`, to: today, label: 'This month' };
  if (key === 'last_month') {
    const end = addDays(`${m}-01`, -1);
    return { key, from: `${end.slice(0, 7)}-01`, to: end, label: 'Last month' };
  }
  const n = key === '7d' ? 7 : key === '14d' ? 14 : key === '90d' ? 90 : 30;
  return { key: `${n}d`, from: addDays(today, -(n - 1)), to: today, label: `Last ${n} days` };
}

export function dailyPage(rows: DayRow[], R: DailyRange, today: string, who: string) {
  const t = metrics(totals(rows));
  const chip = (k: string, label: string) => `<a class="chip${R.key === k ? ' on' : ''}" href="/daily?range=${k}">${label}</a>`;
  const body = rows.map(r => `<tr><th scope="row">${fmtDate(r.day)}${r.day === today ? ' <span class="of">so far</span>' : ''}</th>${cells(metrics(r))}</tr>`).join('');
  const css = `<style>
    .dd{min-width:1180px}.dd th,.dd td{padding:7px 8px;white-space:nowrap}.dd thead th{position:sticky;top:0;background:var(--card);z-index:1;vertical-align:bottom;white-space:normal;min-width:72px}
    .dd th[scope=row]{font-weight:600;font-size:13px;position:sticky;left:0;background:var(--card)}
    .dd tr.bench td,.dd tr.bench th{font-size:12px;color:var(--muted);font-style:italic;background:var(--bg)}
    .dd tr.tot td,.dd tr.tot th{font-weight:700;border-bottom:2px solid var(--ink)}
    .dd td.good{color:var(--good)}.dd td.warn{color:var(--warn)}.dd td.bad{color:var(--bad);font-weight:600}
    .dd .of{display:block;font-size:11px;color:var(--muted);font-weight:400}.dd .na{color:var(--line)}
    .wrap{max-height:78vh;overflow:auto;border:1px solid var(--line);border-radius:10px;background:var(--card)}
    main{max-width:1320px}.small{font-size:13px}
  </style>`;
  return page('Daily dashboard', `${css}<h1>Daily dashboard</h1>
  <div class="sub">Main funnel · signed in as ${esc(who)} · <a href="/">Funnels</a> · <a href="/f/main">Funnel page</a> · <a href="/daily.csv?from=${R.from}&to=${R.to}">Download CSV</a></div>
  <div class="range">${chip('7d', '7 days')}${chip('14d', '14 days')}${chip('30d', '30 days')}${chip('mtd', 'This month')}${chip('last_month', 'Last month')}${chip('90d', '90 days')}
    <form class="custom" method="get" action="/daily"><input type="date" name="from" value="${R.from}"> to <input type="date" name="to" value="${R.to}"><button>Go</button></form></div>
  <h2>${esc(R.label)}</h2>
  <div class="wrap"><table class="dd"><thead><tr>${HEADERS.map(h => `<th${h === 'Date' ? '' : ' class="num"'}>${esc(h)}</th>`).join('')}</tr></thead><tbody>
    <tr class="bench">${BENCHMARKS.map((b, i) => (i === 0 ? `<th scope="row">${b}</th>` : `<td class="num">${esc(b)}</td>`)).join('')}</tr>
    <tr class="tot"><th scope="row">Total</th>${cells(t)}</tr>
    ${body}</tbody></table></div>
  <h2>How each column is counted</h2>
  <div class="card small"><ul>
    <li><b>Ad Spend, CPM, Link CTR</b> come from Meta (the funnel's ad account), by the ad account's day. Link CTR = link clicks ÷ impressions. Today is partial.</li>
    <li><b>Booked Calls</b> = calls booked that day on the sales calendars (GHL, US Central, one per person per day, cancelled ones dropped). The small % is booked calls ÷ link clicks.</li>
    <li><b>Call Show Rate</b> and <b>Close Rate</b> use calls <i>held</i> that day and each person's Sales-pipeline stage. Calls still at Demo Booked aren't counted as shows yet, so recent days read low until the deals are moved (see <a href="/fix">Fix list</a>).</li>
    <li><b>Deals Closed</b> = DFY Closed + UGC-Only Closed, on the call date. <b>Cash Collected</b> = new-buyer cash (Whop + ACH/wire), by payment day, net of refunds, renewals left out.</li>
    <li><b>Cash Per Booked Call</b> = cash ÷ booked calls. <b>Cash ROAS</b> = cash ÷ spend. Daily figures jump around because cash lands days after the booking, so read the Total row.</li>
    <li><b>VSL Play Rate / Watch Time</b> stay blank until there's a tracked VSL in the funnel.</li>
    <li>Colours follow the benchmark row: green = at or better than benchmark, amber = below, red = under the floor.</li>
  </ul></div>`);
}

// Same layout as the sheet: header, benchmark row, then one row per day (oldest first), plain numbers.
export function dailyCsv(rows: DayRow[]) {
  const q = (v: unknown) => { const s = v == null ? '' : String(v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const r2 = (x: number | null, dp = 2) => (x == null || !isFinite(x) ? '' : Number(x.toFixed(dp)));
  const lines = [HEADERS, BENCHMARKS];
  for (const r of [...rows].reverse()) {
    const m = metrics(r);
    lines.push([fmtDate(r.day), r2(m.spend), r2(m.cpm), r2(m.ctr, 4), m.booked ?? '', r2(m.cost_per_booked), '', '', r2(m.show_rate, 4), r2(m.close_rate, 4),
      m.closes ?? '', r2(m.cash), r2(m.cash_per_booked), r2(m.roas)].map(String));
  }
  return lines.map(l => l.map(q).join(',')).join('\n') + '\n';
}
