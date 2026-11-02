// GoHighLevel → daily bookings / shows / closes, by call date.
// Calendars say who booked; nobody marks Showed there, so shows and closes come
// from the contact's Sales-pipeline stage (Drew, 2026-11-01).

export interface GhlSource {
  calendars: string[];        // calendar names that are sales calls
  pipeline: string;           // pipeline name holding call outcomes
  no_show_stages: string[];   // stages that mean the call didn't happen
  pending_stages: string[];   // stage that should have moved after the call
  close_stages: string[];
}

export interface GhlAppt { contactId: string; startTime: string; appointmentStatus: string; calendar: string; title?: string; dateAdded?: string }
export interface GhlOpp { contactId: string; stage: string; updatedAt: string; email?: string; name?: string; stageAt?: string }

// bookings/shows/closes by CALL date; bookings_made by the day the call was BOOKED (US Central).
export interface GhlDay { day: string; bookings: number; shows_1: number; closes: number; bookings_made: number }

const centralDay = (iso: string) => new Date(iso).toLocaleDateString('en-CA', { timeZone: 'America/Chicago' });
// Something a person fixes in GHL; the dashboard lists it until the next pull no longer finds it.
export interface Issue { kind: 'call_needs_outcome' | 'booked_no_deal' | 'buyer_not_closed' | 'buyer_to_confirm'; ref: string; label: string; detail: string; day: string; contact?: string }
export interface GhlResult { rows: GhlDay[]; warnings: { stale_pending: number; no_opportunity: number; duplicates_dropped: number }; issues: Issue[] }

// Pure: appointments + opportunities → one row per call date. Only days before `today`.
export function toDaily(src: GhlSource, appts: GhlAppt[], opps: GhlOpp[], today: string): GhlResult {
  // Latest Sales opportunity per contact.
  const stageOf = new Map<string, GhlOpp>();
  for (const o of opps) {
    const prev = stageOf.get(o.contactId);
    if (!prev || o.updatedAt > prev.updatedAt) stageOf.set(o.contactId, o);
  }
  // One booking per contact: their latest non-cancelled past call (reschedules book twice).
  const latest = new Map<string, GhlAppt>();
  const made = new Map<string, Set<string>>(); // booked day -> contacts (one per contact per day)
  let kept = 0;
  for (const a of appts) {
    if (a.appointmentStatus === 'cancelled' || !src.calendars.includes(a.calendar)) continue;
    if (a.dateAdded) {
      const bd = centralDay(a.dateAdded);
      if (bd < today) (made.get(bd) ?? made.set(bd, new Set()).get(bd)!).add(a.contactId);
    }
    const day = a.startTime.slice(0, 10); // GHL startTime is location-local with offset
    if (day >= today) continue;
    kept++;
    const prev = latest.get(a.contactId);
    if (!prev || a.startTime > prev.startTime) latest.set(a.contactId, a);
  }
  const days = new Map<string, GhlDay>();
  const warnings = { stale_pending: 0, no_opportunity: 0, duplicates_dropped: kept - latest.size };
  const issues: Issue[] = [];
  for (const a of latest.values()) {
    const day = a.startTime.slice(0, 10);
    const row = days.get(day) ?? { day, bookings: 0, shows_1: 0, closes: 0, bookings_made: 0 };
    row.bookings++;
    const opp = stageOf.get(a.contactId);
    if (!opp) {
      warnings.no_opportunity++;
      issues.push({ kind: 'booked_no_deal', ref: a.contactId, contact: a.contactId, label: a.title ?? 'Booked call', day, detail: `${a.calendar}: no deal in ${src.pipeline}` });
    } else if (src.pending_stages.includes(opp.stage)) {
      warnings.stale_pending++;
      issues.push({ kind: 'call_needs_outcome', ref: a.contactId, contact: a.contactId, label: opp.name || a.title || 'Booked call', day, detail: `still at ${opp.stage}` });
    }
    else if (!src.no_show_stages.includes(opp.stage)) {
      row.shows_1++;
      if (src.close_stages.includes(opp.stage)) row.closes++;
    }
    days.set(day, row);
  }
  for (const [day, who] of made) {
    const row = days.get(day) ?? { day, bookings: 0, shows_1: 0, closes: 0, bookings_made: 0 };
    row.bookings_made = who.size;
    days.set(day, row);
  }
  return { rows: [...days.values()].sort((a, b) => a.day.localeCompare(b.day)), warnings, issues };
}

const BASE = 'https://services.leadconnectorhq.com';

async function get(token: string, path: string, version: string) {
  const r = await fetch(BASE + path, { headers: { Authorization: `Bearer ${token}`, Accept: 'application/json', Version: version } });
  if (!r.ok) throw new Error(`GHL ${r.status} on ${path.split('?')[0]}`);
  return r.json() as Promise<any>;
}

export async function pullGhl(token: string, locationId: string, src: GhlSource, start: string, today: string): Promise<GhlResult> {
  const cals: { id: string; name: string }[] = (await get(token, `/calendars/?locationId=${locationId}`, '2021-04-15')).calendars;
  const startMs = Date.parse(`${start}T00:00:00Z`) - 86_400_000;
  const endMs = Date.parse(`${today}T00:00:00Z`) + 90 * 86_400_000; // future calls too: they were booked in the window
  const appts: GhlAppt[] = [];
  for (const c of cals.filter(c => src.calendars.includes(c.name))) {
    const d = await get(token, `/calendars/events?locationId=${locationId}&calendarId=${c.id}&startTime=${startMs}&endTime=${endMs}`, '2021-04-15');
    for (const e of d.events ?? []) appts.push({ contactId: e.contactId, startTime: e.startTime, appointmentStatus: e.appointmentStatus, calendar: c.name, title: e.title, dateAdded: e.dateAdded });
  }
  const opps = await fetchDeals(token, locationId, src.pipeline);
  const res = toDaily(src, appts, opps, today);
  return { ...res, rows: res.rows.filter(r => r.day >= start), issues: res.issues.filter(i => i.day >= start) };
}

// Every deal in one pipeline, with the contact's email and name (for tracing Whop buyers).
export async function fetchDeals(token: string, locationId: string, pipeline: string): Promise<GhlOpp[]> {
  const pipes = (await get(token, `/opportunities/pipelines?locationId=${locationId}`, '2021-07-28')).pipelines;
  const pipe = pipes.find((p: any) => p.name === pipeline);
  if (!pipe) throw new Error(`GHL pipeline "${pipeline}" not found`);
  const stageName = new Map<string, string>(pipe.stages.map((s: any) => [s.id, s.name]));
  const opps: GhlOpp[] = [];
  let path: string | null = `/opportunities/search?location_id=${locationId}&pipeline_id=${pipe.id}&limit=100`;
  for (let page = 0; path && page < 50; page++) {
    const d = await get(token, path, '2021-07-28');
    for (const o of d.opportunities ?? []) opps.push({
      contactId: o.contactId, stage: stageName.get(o.pipelineStageId) ?? '?', updatedAt: o.updatedAt, stageAt: o.lastStageChangeAt,
      email: (o.contact?.email ?? '').trim().toLowerCase(), name: o.contact?.name ?? o.name ?? '',
    });
    path = d.meta?.nextPageUrl ? d.meta.nextPageUrl.replace(BASE, '') : null;
  }
  return opps;
}
