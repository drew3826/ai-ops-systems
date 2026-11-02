import { test } from 'node:test';
import assert from 'node:assert/strict';
import { toDaily } from '../src/sources/meta.ts';

test('Meta daily rows map reach → unique_impressions and sort by day', () => {
  const rows = toDaily([
    { date_start: '2026-10-03', date_stop: '2026-10-03', spend: '1000.5', impressions: '6000', reach: '4000', unique_inline_link_clicks: '80', inline_link_clicks: '95' },
    { date_start: '2026-10-02', date_stop: '2026-10-02', spend: '900', impressions: '5000', reach: '3500' },
  ]);
  assert.deepEqual(rows, [
    { day: '2026-10-02', spend: 900, impressions: 5000, unique_impressions: 3500, unique_clicks: 0, link_clicks: 0 },
    { day: '2026-10-03', spend: 1000.5, impressions: 6000, unique_impressions: 4000, unique_clicks: 80, link_clicks: 95 },
  ]);
});
