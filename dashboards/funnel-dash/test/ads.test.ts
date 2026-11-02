import { test } from 'node:test';
import assert from 'node:assert/strict';
import { adRules, addDays, autoResult, baseline, dailyRules, keepActions, localNow, looksLikeOutage, resultCount, statusRules, type AccountState, type Day } from '../src/ads/rules.ts';

const acct = (o: Partial<AccountState> = {}): AccountState => ({ id: 'act_1', name: 'Test', managed: true, status: 1, disable_reason: null, timezone: 'America/Chicago',
  spend_cap: null, amount_spent: null, today_spend: 0, result_action: 'lead', ...o });
const TODAY = '2026-11-22';
const days = (n: number, spend: number, leads: number, end = addDays(TODAY, -1)): Day[] =>
  Array.from({ length: n }, (_, i) => ({ day: addDays(end, -i), spend, impressions: 1000, clicks: 20, actions: { lead: leads } }));

test('result counting takes the first alias, never sums', () => {
  assert.equal(resultCount({ omni_purchase: 34, purchase: 34, 'offsite_conversion.fb_pixel_purchase': 34 }, 'purchase'), 34);
  assert.equal(resultCount({ 'onsite_conversion.lead_grouped': 5 }, 'lead'), 5);
  assert.deepEqual(keepActions([{ action_type: 'lead', value: '3' }, { action_type: 'video_view', value: '900' }]), { lead: 3 });
  assert.equal(autoResult({ omni_purchase: 58, lead: 90 }), 'purchase');
  assert.equal(autoResult({ lead: 2 }), null);
});

test('baseline is 30 days ending 4 days ago', () => {
  const d = [...days(3, 1000, 0), ...days(30, 100, 2, addDays(TODAY, -4))];
  const b = baseline(d, TODAY, 'lead');
  assert.equal(b.days, 30);
  assert.equal(b.cpr, 50);
});

test('no spend fires only past noon with a real average', () => {
  const d = days(7, 200, 4);
  assert.equal(statusRules(acct(), d, 13, TODAY).map(f => f.rule).join(), 'no_spend');
  assert.equal(statusRules(acct(), d, 10, TODAY).length, 0);
  assert.equal(statusRules(acct(), days(7, 30, 1), 13, TODAY).length, 0);
});

test('billing, disabled, cap and spike', () => {
  const d = days(7, 100, 4);
  assert.deepEqual(statusRules(acct({ status: 3, today_spend: 50 }), d, 9, TODAY).map(f => f.rule), ['payment_failed']);
  assert.deepEqual(statusRules(acct({ status: 2, today_spend: 50 }), d, 9, TODAY).map(f => f.rule), ['account_disabled']);
  assert.deepEqual(statusRules(acct({ spend_cap: 1000, amount_spent: 800, today_spend: 50 }), d, 9, TODAY).map(f => f.rule), ['spend_cap']);
  assert.deepEqual(statusRules(acct({ today_spend: 250 }), d, 14, TODAY).map(f => f.rule), ['spend_spike']);
  assert.equal(statusRules(acct({ today_spend: 150 }), d, 14, TODAY).length, 0);
});

test('tracking collapse: results halve while spend is normal', () => {
  const d = [{ day: addDays(TODAY, -1), spend: 100, impressions: 1000, clicks: 20, actions: { lead: 2 } }, ...days(7, 100, 8, addDays(TODAY, -2))];
  assert.equal(dailyRules(acct(), d, TODAY)[0]?.rule, 'tracking_collapse');
  // Spend also fell: that's delivery, not tracking.
  d[0] = { ...d[0], spend: 40 };
  assert.equal(dailyRules(acct(), d, TODAY).length, 0);
  // Too few results to judge (2.4/day: a 1-result day is noise).
  assert.equal(dailyRules(acct(), [{ ...d[0], spend: 100, actions: { lead: 1 } }, ...days(7, 100, 2.4, addDays(TODAY, -2))], TODAY).length, 0);
});

test('spending with no results: zero-result run costs 2x the usual cost per result', () => {
  const d = [...days(9, 250, 0), ...days(30, 250, 0.5, addDays(TODAY, -10))]; // usual $500/lead, then 9 days at $0 leads
  const f = dailyRules(acct(), d, TODAY);
  assert.deepEqual(f.map(x => x.rule), ['no_results']);
  assert.match(f[0].detail, /No leads for 9 days.*\$2,250/);
  assert.equal(dailyRules(acct(), [...days(1, 250, 0), ...days(30, 250, 0.5, addDays(TODAY, -2))], TODAY).length, 0); // 1 day is not a run
});

test('top ad rejected needs 20%+ of 7-day spend', () => {
  const ads = [
    { ad_id: '1', name: 'Winner', effective_status: 'DISAPPROVED', review: 'Personal attributes', spend_7d: 300 },
    { ad_id: '2', name: 'Small', effective_status: 'DISAPPROVED', review: null, spend_7d: 50 },
    { ad_id: '3', name: 'Other', effective_status: 'ACTIVE', review: null, spend_7d: 650 },
  ];
  const f = adRules(acct(), ads);
  assert.equal(f.length, 1);
  assert.match(f[0].detail, /Winner.*30%.*Personal attributes/);
});

test('outage guard and local time', () => {
  const nos = ['a', 'b', 'c'].map(id => ({ key: id, account_id: id, rule: 'no_spend', severity: 'urgent' as const, title: '', detail: '', action: '' }));
  assert.equal(looksLikeOutage(nos, 4), true);
  assert.equal(looksLikeOutage(nos.slice(0, 1), 4), false);
  assert.deepEqual(localNow('US/Central', new Date('2026-11-22T05:30:00Z')), { day: '2026-11-21', hour: 23 });
  assert.equal(localNow('Not/AZone', new Date('2026-11-22T18:00:00Z')).hour, 12);
});
