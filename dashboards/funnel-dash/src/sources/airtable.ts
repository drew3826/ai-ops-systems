// Airtable Client Hub → what the Whop source needs to spot repeat clients.
import type { KnownClient } from './whop.ts';
import { domainOf } from './whop.ts';

// Placeholder ids: set them to your own base's field and table ids.
const F = {
  clientEmail: 'FIELD_ID_CLIENTEMAIL', clientWebsite: 'FIELD_ID_CLIENTWEBSITE',     // Clients
  purchaseClient: 'FIELD_ID_PURCHASECLIENT', purchaseDate: 'FIELD_ID_PURCHASEDATE',  // Ad Purchases
  identityClient: 'FIELD_ID_IDENTITYCLIENT', identityWhopUser: 'FIELD_ID_IDENTITYWHOPUSER', // Billing Identities
};

async function all(token: string, base: string, table: string, fields: string[]) {
  const out: { id: string; createdTime: string; fields: Record<string, any> }[] = [];
  let offset: string | undefined;
  for (let page = 0; page < 50; page++) {
    const q = new URLSearchParams({ pageSize: '100', returnFieldsByFieldId: 'true' });
    for (const f of fields) q.append('fields[]', f);
    if (offset) q.set('offset', offset);
    const r = await fetch(`https://api.airtable.com/v0/${base}/${table}?${q}`, { headers: { Authorization: `Bearer ${token}` } });
    if (!r.ok) throw new Error(`Airtable ${r.status} on ${table}`);
    const d: any = await r.json();
    out.push(...d.records);
    if (!(offset = d.offset)) break;
  }
  return out;
}

export async function fetchClientContext(token: string, base: string) {
  const [clients, purchases, identities] = await Promise.all([
    all(token, base, 'TABLE_ID_CLIENTS', [F.clientEmail, F.clientWebsite]),
    all(token, base, 'TABLE_ID_AD_PURCHASES', [F.purchaseClient, F.purchaseDate]),
    all(token, base, 'TABLE_ID_BILLING_IDENTITIES', [F.identityClient, F.identityWhopUser]),
  ]);
  const firstOrder = new Map<string, string>();
  for (const p of purchases) {
    const day = p.fields[F.purchaseDate];
    for (const c of p.fields[F.purchaseClient] ?? []) if (day && (!firstOrder.has(c) || day < firstOrder.get(c)!)) firstOrder.set(c, day);
  }
  // A client record is made at onboarding, so its creation date also marks a first order
  // (many past orders were never logged in Ad Purchases).
  for (const c of clients) {
    const made = c.createdTime.slice(0, 10);
    if (!firstOrder.has(c.id) || made < firstOrder.get(c.id)!) firstOrder.set(c.id, made);
  }
  const known: KnownClient[] = clients.map(c => ({
    id: c.id,
    domains: [c.fields[F.clientEmail], c.fields[F.clientWebsite]].filter(Boolean).map((x: string) => domainOf(x)).filter(Boolean),
    first_order_day: firstOrder.get(c.id) ?? null,
  }));
  const clientOfUser = new Map<string, string>();
  for (const i of identities) {
    const u = i.fields[F.identityWhopUser], c = (i.fields[F.identityClient] ?? [])[0];
    if (u && c) clientOfUser.set(u, c);
  }
  return { clients: known, clientOfUser };
}
