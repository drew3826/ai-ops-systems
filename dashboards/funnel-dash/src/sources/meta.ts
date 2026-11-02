// Meta Marketing API → daily spend, impressions, reach, unique link clicks (account level,
// days in the ad account's own timezone). Token: a Meta system user with ads_read.
// Reach and unique clicks are daily uniques; a window sums them, so window "unique CTR" is the
// spend-weighted daily average rather than Meta's de-duplicated window figure.

export interface MetaSource { ad_account: string } // act_...

export interface MetaDay { day: string; spend: number; impressions: number; unique_impressions: number; unique_clicks: number; link_clicks: number }
export interface MetaResult { rows: MetaDay[]; warnings: Record<string, never> }

const VERSION = 'v26.0';

export function toDaily(data: Record<string, string>[]): MetaDay[] {
  return data
    .map(d => ({
      day: d.date_start,
      spend: Number(d.spend ?? 0),
      impressions: Number(d.impressions ?? 0),
      unique_impressions: Number(d.reach ?? 0),
      unique_clicks: Number(d.unique_inline_link_clicks ?? 0),
      link_clicks: Number(d.inline_link_clicks ?? 0),
    }))
    .sort((a, b) => a.day.localeCompare(b.day));
}

const CHUNK_DAYS = 90; // long day-by-day ranges come back empty from Meta, so ask 90 days at a time
const addDays = (d: string, n: number) => new Date(Date.parse(d) + n * 86_400_000).toISOString().slice(0, 10);

export async function pullMeta(token: string, src: MetaSource, start: string, end: string): Promise<MetaResult> {
  const data: Record<string, string>[] = [];
  for (let from = start; from <= end; from = addDays(from, CHUNK_DAYS)) {
    const to = addDays(from, CHUNK_DAYS - 1) < end ? addDays(from, CHUNK_DAYS - 1) : end;
    const q = new URLSearchParams({
      fields: 'spend,impressions,reach,unique_inline_link_clicks,inline_link_clicks',
      level: 'account',
      time_increment: '1',
      time_range: JSON.stringify({ since: from, until: to }),
      limit: '100',
      access_token: token,
    });
    let url: string | null = `https://graph.facebook.com/${VERSION}/${src.ad_account}/insights?${q}`;
    for (let page = 0; url && page < 20; page++) {
      const r = await fetch(url);
      const d: any = await r.json();
      if (!r.ok) throw new Error(`Meta ${r.status}: ${d?.error?.message ?? 'error'}`);
      data.push(...(d.data ?? []));
      url = d.paging?.next ?? null;
    }
  }
  return { rows: toDaily(data), warnings: {} };
}
