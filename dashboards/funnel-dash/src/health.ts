// Data health: is every source fresh, and what can a person fix at the source?
// Shown as a bar at the top of every page, with a Fix list page and a Refresh button.
import { esc, page } from './pages.ts';

interface D1 { prepare(sql: string): { bind(...v: unknown[]): any; all<T>(): Promise<{ results: T[] }>; first<T>(): Promise<T | null> } }

const DAILY = ['meta', 'ghl', 'whop'];          // pulled automatically every morning
const STALE_HOURS = 26;
const NAMES: Record<string, string> = { meta: 'Meta', ghl: 'GHL', whop: 'Whop', bank: 'Bank deposits' };

export interface Health {
  sources: { source: string; run_at: string; ok: number; warnings: string | null; hours: number }[];
  issues: { kind: string; n: number }[];
}
export interface IssueRow { kind: string; ref: string; label: string; detail: string; day: string; link: string | null }

export async function loadHealth(db: D1, funnel: string): Promise<Health> {
  const sources = (await db.prepare(`SELECT source, run_at, ok, warnings FROM ingest_runs i WHERE funnel_id = ?
    AND id = (SELECT MAX(id) FROM ingest_runs WHERE funnel_id = i.funnel_id AND source = i.source)`).bind(funnel).all<Health['sources'][0]>()).results
    .map(r => ({ ...r, hours: (Date.now() - Date.parse(r.run_at.replace(' ', 'T') + 'Z')) / 3_600_000 }));
  const issues = (await db.prepare('SELECT kind, COUNT(*) AS n FROM issues WHERE funnel_id = ? GROUP BY kind').bind(funnel).all<{ kind: string; n: number }>()).results;
  return { sources, issues };
}

const when = (run_at: string) => {
  const d = new Date(run_at.replace(' ', 'T') + 'Z');
  return d.toLocaleString('en-US', { timeZone: 'America/Chicago', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
};
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

// The bar: one chip per source (green/red), one per fixable issue type, and Refresh.
export function healthBar(h: Health, funnel: string) {
  const css = `<style>.hb{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:0 0 18px;padding:10px 12px;border:1px solid var(--line);border-radius:10px;background:var(--card);font-size:13px}
    .hb .c{display:inline-flex;align-items:center;gap:6px;padding:3px 9px;border-radius:99px;border:1px solid var(--line)}
    .hb .d{width:8px;height:8px;border-radius:50%;background:var(--good)}.hb .c.bad .d{background:var(--bad)}.hb .c.warn .d{background:var(--warn)}
    .hb .c.bad{border-color:var(--bad)}.hb .c.warn{border-color:var(--warn)}.hb a.c{text-decoration:none;color:inherit}
    .hb button{margin-left:auto;font:inherit;padding:4px 12px;border-radius:6px;border:1px solid var(--accent);background:var(--card);color:var(--accent);cursor:pointer}
    .hb .msg{flex-basis:100%;color:var(--muted)}</style>`;
  const chips: string[] = [];
  for (const s of DAILY) {
    const r = h.sources.find(x => x.source === s);
    if (!r) { chips.push(`<span class="c bad"><i class="d"></i>${NAMES[s]}: never pulled</span>`); continue; }
    let err = '';
    try { const w = JSON.parse(r.warnings ?? '{}'); err = typeof w === 'string' ? w : w.kept_existing ?? ''; } catch { err = r.warnings ?? ''; }
    if (!r.ok) chips.push(`<span class="c bad" title="${esc(err)}"><i class="d"></i>${NAMES[s]}: last pull failed (${esc(when(r.run_at))})</span>`);
    else if (r.hours > STALE_HOURS) chips.push(`<span class="c bad"><i class="d"></i>${NAMES[s]}: not updated since ${esc(when(r.run_at))}</span>`);
    else chips.push(`<span class="c"><i class="d"></i>${NAMES[s]} ${esc(when(r.run_at))}</span>`);
  }
  const n = (k: string) => h.issues.find(i => i.kind === k)?.n ?? 0;
  const fix: [string, string][] = [
    ['buyer_to_confirm', plural(n('buyer_to_confirm'), 'new buyer to confirm (new or repeat?)', 'new buyers to confirm (new or repeat?)')],
    ['call_needs_outcome', plural(n('call_needs_outcome'), 'call needs an outcome in GHL', 'calls need an outcome in GHL')],
    ['buyer_not_closed', plural(n('buyer_not_closed'), 'buyer not marked Closed in GHL', 'buyers not marked Closed in GHL')],
    ['booked_no_deal', plural(n('booked_no_deal'), 'booked call has no Sales deal', 'booked calls have no Sales deal')],
  ];
  for (const [k, label] of fix) if (n(k)) chips.push(`<a class="c warn" href="/fix?funnel=${esc(funnel)}#${k}"><i class="d"></i>${label} →</a>`);
  return `${css}<div class="hb" role="status">${chips.join('')}
    <button type="button" id="hb-refresh">Refresh now</button><span class="msg" id="hb-msg" hidden></span></div>
  <script>(() => {
    const b = document.getElementById('hb-refresh'), m = document.getElementById('hb-msg');
    b.addEventListener('click', async () => {
      b.disabled = true; m.hidden = false;
      for (const s of ['ghl', 'meta', 'whop']) {
        m.textContent = 'Pulling ' + ({ghl: 'GHL', meta: 'Meta', whop: 'Whop'})[s] + '…';
        try {
          const r = await fetch('/api/refresh?funnel=${esc(funnel)}&source=' + s, { method: 'POST' });
          const d = await r.json();
          if (!r.ok || d.error) { m.textContent = (d.error || 'Refresh failed') + '. The rest of the page still shows the last good pull.'; b.disabled = false; return; }
        } catch (e) { m.textContent = 'Refresh failed: ' + e.message; b.disabled = false; return; }
      }
      m.textContent = 'Updated. Reloading…'; location.reload();
    });
  })();</script>`;
}

const SECTIONS: [string, string, string, string][] = [
  ['buyer_to_confirm', 'New buyers to confirm', 'Account owner',
    'Each first-time Whop buyer, with how the dashboard counted them and why. Only NEW buyers count toward cash ROAS, so a past client counted as new makes the funnel look better than it is. Click the right answer once; it updates the numbers and is remembered.'],
  ['call_needs_outcome', 'Calls that need an outcome', 'Closer',
    'The call date has passed but the Sales deal is still at Demo Booked, so the dashboard counts it as booked but not showed. Open the contact and move the deal to what happened: No Show, Lost, Warm Follow Up, Bad Fit, DQ, DFY Closed or UGC-Only Closed.'],
  ['buyer_not_closed', 'Buyers not marked Closed', 'Closer or account owner',
    'They paid in Whop, but their Sales deal isn\'t DFY Closed or UGC-Only Closed, so closes and close rate read low. Move their deal to the right Closed stage. If there\'s no deal (they paid with another email or name), find them in GHL and add or fix the deal.'],
  ['booked_no_deal', 'Booked calls with no Sales deal', 'Account owner',
    'Someone booked a sales call but has no deal in the Sales pipeline, so the dashboard can\'t tell if they showed. Add a Sales deal for them, or ignore test bookings.'],
];

export function fixPage(rows: IssueRow[], who: string, funnel: string) {
  const parts = SECTIONS.map(([kind, title, owner, how]) => {
    const list = rows.filter(r => r.kind === kind).sort((a, b) => a.day.localeCompare(b.day));
    const confirm = kind === 'buyer_to_confirm';
    const body = list.length
      ? `<table><tr><th>Who</th><th>Date</th><th>${confirm ? 'How it was counted' : 'Now'}</th><th></th></tr>${list.map(r => `<tr><td>${esc(r.label)}</td><td>${esc(r.day)}</td><td>${esc(r.detail)}</td>
          <td>${confirm ? `<button type="button" class="fx" data-user="${esc(r.ref)}" data-bucket="funnel">New client</button> <button type="button" class="fx" data-user="${esc(r.ref)}" data-bucket="repeat">Repeat client</button>`
            : r.link ? `<a href="${esc(r.link)}" target="_blank" rel="noopener">Open in GHL</a>` : ''}</td></tr>`).join('')}</table>`
      : '<p class="sub">Nothing to fix.</p>';
    return `<h2 id="${kind}">${esc(title)} · ${list.length}</h2><div class="card scroll"><p style="margin-top:0">${esc(how)}<br><span class="sub">Usually fixed by ${esc(owner)}.</span></p>${body}</div>`;
  }).join('');
  return page('Fix list', `<style>.fx{font:inherit;font-size:13px;padding:3px 9px;border-radius:6px;border:1px solid var(--accent);background:var(--card);color:var(--accent);cursor:pointer;white-space:nowrap}.fx:disabled{opacity:.5}</style>
    <div class="sub"><a href="/f/${esc(funnel)}">Back to the dashboard</a> · signed in as ${esc(who)}</div>
    <h1>Fix list</h1><div class="sub">Things to check or fix so the dashboard counts them right. Covers the last 45 days. GHL items drop off after the next pull (every morning, or press Refresh now at the top).</div>${parts}
    <script>document.querySelectorAll('.fx').forEach(b => b.addEventListener('click', async () => {
      const row = b.closest('tr'); row.querySelectorAll('.fx').forEach(x => x.disabled = true); b.textContent = 'Saving…';
      try {
        const r = await fetch('/api/buyer?funnel=${esc(funnel)}&user=' + encodeURIComponent(b.dataset.user) + '&bucket=' + b.dataset.bucket, { method: 'POST' });
        if (!r.ok) throw new Error((await r.json()).error || 'failed');
        row.remove();
      } catch (e) { b.textContent = 'Failed, try again'; row.querySelectorAll('.fx').forEach(x => x.disabled = false); }
    }));</script>`);
}
