// Whop → daily cash collected, by payment date.
// Spec: cash in the door within ~30 days of the sale, not lifetime value. So a
// customer's payments count only inside 30 days of their first paid payment;
// later renewals are left out so retainers don't inflate cash ROAS.

export interface WhopPayment {
  id: string;
  status: string;
  user: string;
  paid_at: number | null;     // unix seconds
  created_at: number;
  final_amount: number;
  refunded_amount: number;
  refunded_at: number | null;
  membership?: string;
  name?: string;              // billing name
  email?: string;             // customer email (v1 has it on every payment)
}

export interface WhopDay { day: string; cash_collected: number; cash_repeat: number; cash_other: number; refunds: number }
export interface WhopResult { rows: WhopDay[]; warnings: { new_customers: number; repeat_cash: number; other_cash: number } }
// funnel = new buyer (cash ROAS) · repeat = client who already bought · other = a person marked it not a funnel sale
export type Bucket = 'funnel' | 'repeat' | 'other';
// First paid payment per buyer: who needs tracing to a Sales deal.
export interface WhopBuyer { user: string; membership?: string; name: string; first_paid_day: string; email?: string }

const NEW_CUSTOMER_DAYS = 30;
// Whop stamps UTC; the agency runs on US Central. Shift so a 9pm sale lands on its local day.
const dayOf = (t: number) => new Date((t - 5 * 3600) * 1000).toISOString().slice(0, 10);

// `bucket(user)` decides where a new buyer's first-30-day cash goes; payments after a buyer's
// first 30 days are renewals and always go to cash_repeat.
export function toDaily(payments: WhopPayment[], start: string, end: string, bucket: (user: string) => Bucket = () => 'funnel'): WhopResult {
  const paid = payments.filter(p => p.status === 'paid').sort((a, b) => (a.paid_at ?? a.created_at) - (b.paid_at ?? b.created_at));
  const first = new Map<string, number>();
  for (const p of paid) if (p.final_amount - p.refunded_amount > 0 && !first.has(p.user)) first.set(p.user, p.paid_at ?? p.created_at);

  const days = new Map<string, WhopDay>();
  const row = (day: string) => days.get(day) ?? days.set(day, { day, cash_collected: 0, cash_repeat: 0, cash_other: 0, refunds: 0 }).get(day)!;
  const warnings = { new_customers: 0, repeat_cash: 0, other_cash: 0 };
  for (const p of paid) {
    const t = p.paid_at ?? p.created_at, day = dayOf(t);
    const f = first.get(p.user);
    if (day >= start && day <= end && f === t) warnings.new_customers++;
    if (day >= start && day <= end) {
      const net = p.final_amount - p.refunded_amount;
      const b: Bucket = f == null || t - f > NEW_CUSTOMER_DAYS * 86400 ? 'repeat' : bucket(p.user);
      if (b === 'funnel') row(day).cash_collected += net;
      else if (b === 'repeat') { row(day).cash_repeat += net; warnings.repeat_cash += net; }
      else { row(day).cash_other += net; warnings.other_cash += net; }
    }
    // Refund shown on the day it happened; cash above is already net of it.
    if (p.refunded_amount && p.refunded_at) {
      const rd = dayOf(p.refunded_at);
      if (rd >= start && rd <= end) row(rd).refunds += p.refunded_amount;
    }
  }
  return { rows: [...days.values()].sort((a, b) => a.day.localeCompare(b.day)), warnings };
}

export function firstBuyers(payments: WhopPayment[]): WhopBuyer[] {
  const seen = new Map<string, WhopBuyer>();
  const paid = payments.filter(p => p.status === 'paid' && p.final_amount - p.refunded_amount > 0)
    .sort((a, b) => (a.paid_at ?? a.created_at) - (b.paid_at ?? b.created_at));
  for (const p of paid) if (!seen.has(p.user))
    seen.set(p.user, { user: p.user, membership: p.membership, name: p.name ?? '', first_paid_day: dayOf(p.paid_at ?? p.created_at), ...(p.email ? { email: p.email } : {}) });
  return [...seen.values()];
}

// Whop REST API v1 (v2 was retired 2026-11-13 and answers 410). Cursor paging; ISO timestamps
// and money objects, mapped back to the v2-shaped WhopPayment the rest of the code uses.
const whop = async (key: string, path: string) => {
  const r = await fetch(`https://api.whop.com/api/v1/${path}`, { headers: { Authorization: `Bearer ${key}` } });
  if (!r.ok) throw new Error(`Whop ${r.status}`);
  return r.json() as Promise<any>;
};

const unix = (iso: string | null | undefined) => (iso ? Math.floor(Date.parse(iso) / 1000) : null);
const money = (m: { amount?: string } | null | undefined) => Number(m?.amount ?? 0);

export function fromV1(p: any): WhopPayment {
  // usd_total is the charge in USD; refunds come in the payment's own currency, so scale them to USD.
  const total = money(p.total), usd = p.usd_total ? money(p.usd_total) : total;
  return {
    id: p.id, status: p.status, user: typeof p.user === 'object' ? p.user?.id : p.user,
    paid_at: unix(p.paid_at), created_at: unix(p.created_at) ?? 0,
    final_amount: usd, refunded_amount: total ? money(p.refunded_amount) * (usd / total) : 0, refunded_at: unix(p.refunded_at),
    membership: p.membership_id ?? undefined,
    name: (p.billing_address?.name ?? p.user?.name ?? '').trim(),
    email: (p.customer_email ?? '').trim().toLowerCase(),
  };
}

// Full history: a renewal can only be told apart from a first sale by looking back.
export async function fetchPayments(key: string): Promise<WhopPayment[]> {
  const all: WhopPayment[] = [];
  let after: string | null = null;
  for (let page = 0; page < 200; page++) {
    const d = await whop(key, `payments?first=100${after ? `&after=${encodeURIComponent(after)}` : ''}`);
    for (const p of d.data ?? []) all.push(fromV1(p));
    if (!d.page_info?.has_next_page) break;
    after = d.page_info.end_cursor;
  }
  return all;
}

// Does a buyer trace to a deal in the sales pipeline? Email first, then a unique exact name
// (people often pay with a different email than they booked with).
export function traceBuyer(email: string, name: string, deals: { email?: string; name?: string }[]): boolean {
  const norm = (x: string | undefined) => (x ?? '').toLowerCase().split(/\s+/).filter(Boolean).join(' ');
  if (email && deals.some(d => d.email === email)) return true;
  const n = norm(name);
  return !!n && deals.filter(d => norm(d.name) === n).length === 1;
}

const FREEMAIL = new Set(['gmail.com', 'yahoo.com', 'hotmail.com', 'outlook.com', 'icloud.com', 'aol.com', 'mail.com',
  'live.com', 'me.com', 'msn.com', 'protonmail.com', 'proton.me', 'ymail.com', 'comcast.net']);
// Company domain of an email or website, or '' for free-mail addresses.
export function domainOf(x: string): string {
  const d = x.toLowerCase().trim().replace(/^https?:\/\//, '').replace(/^www\./, '').split(/[/?#]/)[0].split('@').pop() ?? '';
  return d.includes('.') && !FREEMAIL.has(d) ? d : '';
}

export interface KnownClient { id: string; domains: string[]; first_order_day: string | null }
export interface BuyerContext {
  deals: { email?: string; name?: string; stage?: string; stageAt?: string }[]; // sales-pipeline deals
  earlier: { user: string; email: string; first_paid_day: string; name?: string }[]; // every Whop buyer
  closeStages?: string[];                               // GHL stages that mean the deal closed
  clients: KnownClient[];
  clientOfUser: Map<string, string>;                    // Airtable Billing Identities: Whop user → client
}

const REPEAT_GAP_DAYS = 14; // a client's first order within 2 weeks of this payment is this same sale
const before = (a: string, b: string, days: number) => Date.parse(a) <= Date.parse(b) - days * 86_400_000;

const normName = (x?: string) => (x ?? '').toLowerCase().split(/\s+/).filter(Boolean).join(' ');

// Every new buyer counts as funnel cash (Drew 2026-11-02: unexplained buyers are new business);
// repeat beats funnel, since a client re-buying after a new sales call still isn't new cash.
// Only a person's override marks a buyer 'other'. The reason is shown when someone confirms it.
export function explainBuyer(b: { user: string; email: string; name: string; first_paid_day: string }, ctx: BuyerContext): { bucket: Bucket; reason: string } {
  const dom = domainOf(b.email);
  const linked = ctx.clientOfUser.get(b.user);
  const oldClient = (c: KnownClient) => !!c.first_order_day && before(c.first_order_day, b.first_paid_day, REPEAT_GAP_DAYS);
  const lc = linked ? ctx.clients.find(c => c.id === linked && oldClient(c)) : undefined;
  if (lc) return { bucket: 'repeat', reason: `Airtable client since ${lc.first_order_day}` };
  const co = dom ? ctx.earlier.find(e => e.user !== b.user && domainOf(e.email) === dom && e.first_paid_day < b.first_paid_day) : undefined;
  if (co) return { bucket: 'repeat', reason: `same company (${dom}) bought on ${co.first_paid_day}` };
  const dc = dom ? ctx.clients.find(c => c.domains.includes(dom) && oldClient(c)) : undefined;
  if (dc) return { bucket: 'repeat', reason: `Airtable client (${dom}) since ${dc.first_order_day}` };
  const n = normName(b.name);
  const nm = n ? ctx.earlier.find(e => e.user !== b.user && normName(e.name) === n && e.first_paid_day < b.first_paid_day) : undefined;
  if (nm) return { bucket: 'repeat', reason: `same name as a buyer on ${nm.first_paid_day}` };
  // A Sales deal already Closed more than 30 days before this payment: an existing client.
  const named = n ? ctx.deals.filter(d => normName(d.name) === n) : [];
  const deal = ctx.deals.find(d => b.email && d.email === b.email) ?? (named.length === 1 ? named[0] : undefined);
  if (deal?.stage && ctx.closeStages?.includes(deal.stage) && deal.stageAt && before(deal.stageAt.slice(0, 10), b.first_paid_day, 30))
    return { bucket: 'repeat', reason: `${deal.stage} in GHL on ${deal.stageAt.slice(0, 10)}` };
  return { bucket: 'funnel', reason: deal ? `new: Sales deal in GHL at ${deal.stage}` : 'new: no earlier purchase, client or deal found' };
}

export function classifyBuyer(b: { user: string; email: string; name: string; first_paid_day: string }, ctx: BuyerContext): Bucket {
  return explainBuyer(b, ctx).bucket;
}
