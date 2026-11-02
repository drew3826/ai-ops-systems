import { test } from 'node:test';
import assert from 'node:assert/strict';
import { toDaily, type GhlSource } from '../src/sources/ghl.ts';

const src: GhlSource = {
  calendars: ['Direct To Calendar'], pipeline: 'Sales',
  no_show_stages: ['No Show', 'Cancelled', 'Reschedule'], pending_stages: ['Demo Booked'],
  close_stages: ['DFY Closed', 'UGC-Only Closed'],
};
const appt = (contactId: string, startTime: string, appointmentStatus = 'confirmed', calendar = 'Direct To Calendar') =>
  ({ contactId, startTime, appointmentStatus, calendar });
const opp = (contactId: string, stage: string, updatedAt = '2026-10-20T00:00:00Z') => ({ contactId, stage, updatedAt });

test('bookings, shows and closes land on the call date', () => {
  const r = toDaily(src, [
    appt('a', '2026-10-05T10:00:00-05:00'),
    appt('b', '2026-10-05T11:00:00-05:00'),
    appt('c', '2026-10-06T09:00:00-05:00'),
    appt('d', '2026-10-06T09:30:00-05:00'),
  ], [opp('a', 'UGC-Only Closed'), opp('b', 'Lost'), opp('c', 'No Show'), opp('d', 'Demo Booked')], '2026-11-01');
  assert.deepEqual(r.rows, [
    { day: '2026-10-05', bookings: 2, shows_1: 2, closes: 1, bookings_made: 0 },
    { day: '2026-10-06', bookings: 2, shows_1: 0, closes: 0, bookings_made: 0 },
  ]);
  assert.equal(r.warnings.stale_pending, 1); // d still at Demo Booked after the call
  assert.deepEqual(r.issues.map(i => [i.kind, i.ref, i.day]), [['call_needs_outcome', 'd', '2026-10-06']]);
});

test('cancelled, other calendars, future calls and reschedules', () => {
  const r = toDaily(src, [
    appt('a', '2026-10-05T10:00:00-05:00', 'cancelled'),
    appt('b', '2026-10-05T10:00:00-05:00', 'confirmed', 'Sam Personal Calendar'),
    appt('c', '2026-11-03T10:00:00-05:00'),
    appt('e', '2026-10-07T10:00:00-05:00'),
    appt('e', '2026-10-09T10:00:00-05:00'), // rebooked: count once, on the later call
  ], [opp('e', 'DFY Closed'), opp('e', 'Lost', '2026-09-01T00:00:00Z')], '2026-11-01');
  assert.deepEqual(r.rows, [{ day: '2026-10-09', bookings: 1, shows_1: 1, closes: 1, bookings_made: 0 }]);
  assert.equal(r.warnings.duplicates_dropped, 1);
});

test('booked contact with no Sales opportunity is a warning, not a show', () => {
  const r = toDaily(src, [appt('x', '2026-10-05T10:00:00-05:00')], [], '2026-11-01');
  assert.deepEqual(r.rows, [{ day: '2026-10-05', bookings: 1, shows_1: 0, closes: 0, bookings_made: 0 }]);
  assert.equal(r.warnings.no_opportunity, 1);
});

test('bookings_made counts calls on the day they were booked (US Central), one per contact', () => {
  const r = toDaily(src, [
    // booked 10-03 at 11pm Central (04:00Z next day), call 10-05
    { ...appt('a', '2026-10-05T10:00:00-05:00'), dateAdded: '2026-10-04T04:00:00.000Z' },
    // booked 10-03, call in the future: still a booking on 10-03
    { ...appt('b', '2026-11-20T10:00:00-06:00'), dateAdded: '2026-10-03T15:00:00.000Z' },
    // same contact booked twice the same day (reschedule): one booking
    { ...appt('b', '2026-11-21T10:00:00-06:00'), dateAdded: '2026-10-03T16:00:00.000Z' },
    // cancelled: not counted
    { ...appt('c', '2026-10-06T10:00:00-05:00', 'cancelled'), dateAdded: '2026-10-03T15:00:00.000Z' },
  ], [opp('a', 'Lost')], '2026-11-01');
  assert.deepEqual(r.rows, [
    { day: '2026-10-03', bookings: 0, shows_1: 0, closes: 0, bookings_made: 2 },
    { day: '2026-10-05', bookings: 1, shows_1: 1, closes: 0, bookings_made: 0 },
  ]);
});
