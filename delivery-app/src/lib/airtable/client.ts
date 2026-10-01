import "server-only";
import { BASE_ID } from "./schema";

// Server-only Airtable REST client (spec §3).
// - Token never leaves the server.
// - Global limiter: 4 req/s (Airtable allows 5/s per base).
// - Reads cached for CACHE_TTL_MS; any write clears the cache.
// - Retries 429 and 5xx with exponential backoff.
// - There is deliberately no delete function (§1.4).

const API = process.env.AIRTABLE_API_URL ?? "https://api.airtable.com/v0";
const CACHE_TTL_MS = 45_000;
const MIN_GAP_MS = 250;
const MAX_RETRIES = 5;

export type AirtableRecord = {
  id: string;
  createdTime: string;
  fields: Record<string, unknown>;
};

function token(): string {
  const t = process.env.AIRTABLE_TOKEN;
  if (!t) throw new Error("AIRTABLE_TOKEN is not set");
  return t;
}

let nextSlot = 0;
async function throttle() {
  const now = Date.now();
  const wait = Math.max(0, nextSlot - now);
  nextSlot = Math.max(now, nextSlot) + MIN_GAP_MS;
  if (wait) await new Promise((r) => setTimeout(r, wait));
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    await throttle();
    const res = await fetch(`${API}${path}`, {
      ...init,
      cache: "no-store",
      headers: {
        Authorization: `Bearer ${token()}`,
        "Content-Type": "application/json",
        ...init.headers,
      },
    });
    if (res.ok) return (await res.json()) as T;
    if ((res.status === 429 || res.status >= 500) && attempt < MAX_RETRIES) {
      await new Promise((r) => setTimeout(r, 500 * 2 ** attempt + Math.random() * 200));
      continue;
    }
    const body = await res.text();
    throw new AirtableError(res.status, body);
  }
}

export class AirtableError extends Error {
  constructor(
    public status: number,
    public body: string,
  ) {
    super(`Airtable ${status}: ${body.slice(0, 300)}`);
  }
}

// ---------- cache ----------
const cache = new Map<string, { at: number; value: Promise<unknown> }>();

function cached<T>(key: string, load: () => Promise<T>): Promise<T> {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_TTL_MS) return hit.value as Promise<T>;
  const value = load();
  cache.set(key, { at: Date.now(), value });
  value.catch(() => cache.delete(key));
  return value;
}

export function clearCache() {
  cache.clear();
}

// ---------- reads ----------
type ListOpts = {
  fields?: readonly string[];
  filterByFormula?: string;
};

export function listAll(tableId: string, opts: ListOpts = {}): Promise<AirtableRecord[]> {
  const key = `list:${tableId}:${JSON.stringify(opts)}`;
  return cached(key, async () => {
    const out: AirtableRecord[] = [];
    let offset: string | undefined;
    do {
      const body: Record<string, unknown> = { returnFieldsByFieldId: true, pageSize: 100 };
      if (opts.fields) body.fields = opts.fields;
      if (opts.filterByFormula) body.filterByFormula = opts.filterByFormula;
      if (offset) body.offset = offset;
      const page = await request<{ records: AirtableRecord[]; offset?: string }>(
        `/${BASE_ID}/${tableId}/listRecords`,
        { method: "POST", body: JSON.stringify(body) },
      );
      out.push(...page.records);
      offset = page.offset;
    } while (offset);
    return out;
  });
}

export function getRecords(tableId: string, ids: string[], fields?: readonly string[]) {
  if (!ids.length) return Promise.resolve([] as AirtableRecord[]);
  const formula = `OR(${ids.map((id) => `RECORD_ID()='${id}'`).join(",")})`;
  return listAll(tableId, { fields, filterByFormula: formula });
}

export type SchemaField = {
  id: string;
  name: string;
  type: string;
  options?: { choices?: { id: string; name: string }[] };
};
export type SchemaTable = { id: string; name: string; fields: SchemaField[] };

export function getSchema(): Promise<SchemaTable[]> {
  return cached("schema", async () => {
    const res = await request<{ tables: SchemaTable[] }>(`/meta/bases/${BASE_ID}/tables`);
    return res.tables;
  });
}

// ---------- writes ----------
// Never typecast: a bad select value must fail, not create a new option (§1.2).

function chunk<T>(arr: T[], n: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < arr.length; i += n) out.push(arr.slice(i, i + n));
  return out;
}

export async function updateRecords(
  tableId: string,
  updates: { id: string; fields: Record<string, unknown> }[],
  actor: string,
): Promise<AirtableRecord[]> {
  const out: AirtableRecord[] = [];
  for (const part of chunk(updates, 10)) {
    const res = await request<{ records: AirtableRecord[] }>(`/${BASE_ID}/${tableId}`, {
      method: "PATCH",
      body: JSON.stringify({ records: part, returnFieldsByFieldId: true, typecast: false }),
    });
    out.push(...res.records);
  }
  logWrite("update", tableId, updates, actor);
  clearCache();
  return out;
}

export async function createRecords(
  tableId: string,
  records: { fields: Record<string, unknown> }[],
  actor: string,
): Promise<AirtableRecord[]> {
  const out: AirtableRecord[] = [];
  for (const part of chunk(records, 10)) {
    const res = await request<{ records: AirtableRecord[] }>(`/${BASE_ID}/${tableId}`, {
      method: "POST",
      body: JSON.stringify({ records: part, returnFieldsByFieldId: true, typecast: false }),
    });
    out.push(...res.records);
  }
  logWrite("create", tableId, records, actor);
  clearCache();
  return out;
}

function logWrite(kind: string, tableId: string, payload: unknown, actor: string) {
  // §2: every write records who made it.
  console.log(JSON.stringify({ at: new Date().toISOString(), actor, kind, tableId, payload }));
}
