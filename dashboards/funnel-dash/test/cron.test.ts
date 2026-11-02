import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cronJob } from '../src/worker.ts';

test('one cron: each half-hour slot runs one job', () => {
  assert.equal(cronJob(new Date('2026-11-23T10:30:00Z')), 'ads_daily');
  assert.equal(cronJob(new Date('2026-11-23T11:00:00Z')), 'funnel');
  assert.equal(cronJob(new Date('2026-11-23T11:30:05Z')), 'whop');
  assert.equal(cronJob(new Date('2026-11-24T13:00:00Z')), 'weekly'); // Tuesday
  assert.equal(cronJob(new Date('2026-11-23T13:00:00Z')), 'ads');    // Monday
  assert.equal(cronJob(new Date('2026-11-23T18:30:00Z')), 'ads');
});
