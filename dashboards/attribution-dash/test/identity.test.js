import { test } from "node:test";
import assert from "node:assert/strict";
import { clickIds, slimAttr, pickConfirmTime } from "../src/identity.js";
import { channelOf } from "../src/channel.js";

const ghlAttr = {
  url: "https://example.com/cal/learn-more?first_name=Jo&email=jo%40x.com&fbclid=FB123&utm_medium=paid&utm_source=ig",
  utmSource: "ig", utmMedium: "paid", campaign: "120", referrer: "https://instagram.com/", sessionSource: "Social media",
};

test("click ids come from GHL landing URLs", () => {
  assert.deepEqual(clickIds(ghlAttr, { url: "https://example.com/?gclid=G1" }, null), ["FB123", "G1"]);
  assert.deepEqual(clickIds({ url: "not a url" }), []);
});

test("slimAttr drops personal data from GHL URLs", () => {
  const s = slimAttr(ghlAttr);
  assert.equal(s.path, "/cal/learn-more");
  assert.equal(s.referrer, "instagram.com");
  assert.ok(!JSON.stringify(s).includes("jo"));
});

test("confirm_time only links a single unclaimed visitor", () => {
  assert.equal(pickConfirmTime([{ vid: "a" }, { vid: "a" }], new Set()), "a");
  assert.equal(pickConfirmTime([{ vid: "a" }, { vid: "b" }], new Set()), null);
  assert.equal(pickConfirmTime([{ vid: "a" }, { vid: "b" }], new Set(["a"])), "b");
  assert.equal(pickConfirmTime([], new Set()), null);
});

test("confirmation redirect is internal, not a campaign", () => {
  assert.equal(channelOf({ utm_source: "ghl", utm_medium: "confirmation", utm_campaign: "precall_deck" })[0], "internal");
  assert.equal(channelOf({ cid: "abc12345" })[0], "internal");
});

import { journey, byChannel, outcome } from "../src/report.js";
import { parseRange } from "../src/worker.js";

test("journey: first, last and any touch from tracked visits", () => {
  const b = { booked_at: 10_000_000, click_ids: "[]" };
  const t = [
    { ts: 1000, channel: "google_paid", channel_source: "google" },
    { ts: 2000, channel: "internal" },
    { ts: 5000, channel: "meta_paid", channel_source: "ig" },
    { ts: 20_000_000, channel: "direct" }, // after booking: ignored
  ];
  const j = journey(b, t, ["confirm_time", "cid"]);
  assert.equal(j.basis, "tracked");
  assert.equal(j.method, "cid");
  assert.equal(j.first.channel, "google_paid");
  assert.equal(j.last.channel, "meta_paid");
  assert.deepEqual(j.any.map((a) => a.channel), ["google_paid", "meta_paid"]);
});

test("journey falls back to GHL attribution when not linked", () => {
  const b = { booked_at: 1, click_ids: '["FB1"]', ghl_first: JSON.stringify({ source: "ig", medium: "paid", referrer: "instagram.com" }), ghl_last: "null" };
  const j = journey(b, [], []);
  assert.equal(j.basis, "ghl");
  assert.equal(j.first.channel, "meta_paid");
  assert.equal(journey({ booked_at: 1, click_ids: "[]", ghl_first: "null", ghl_last: "null" }, [], []).basis, "none");
});

test("outcomes follow the funnel-dash stage rules", () => {
  assert.deepEqual(outcome("Demo Booked"), { showed: false, closed: false });
  assert.deepEqual(outcome("No Show"), { showed: false, closed: false });
  assert.deepEqual(outcome("Warm Follow Up"), { showed: true, closed: false });
  assert.deepEqual(outcome("DFY Closed"), { showed: true, closed: true });
});

test("byChannel counts any-touch per channel and unknowns", () => {
  const rows = [
    { basis: "tracked", any: [{ channel: "meta_paid", source: "ig" }, { channel: "organic_search", source: "google" }], first: { channel: "meta_paid" }, last: { channel: "organic_search" }, showed: true, closed: false, bought: false },
    { basis: "none", any: [], first: null, last: null, showed: false, closed: false, bought: false },
  ];
  const any = byChannel(rows, [{ channel: "meta_paid", n: 5 }], "any");
  assert.equal(any.find((c) => c.channel === "meta_paid").booked, 1);
  assert.equal(any.find((c) => c.channel === "meta_paid").visitors, 5);
  assert.equal(any.find((c) => c.channel === "unknown").booked, 1);
  assert.equal(byChannel(rows, [], "last").find((c) => c.channel === "organic_search").booked, 1);
});

test("parseRange", () => {
  const hs = Date.parse("2026-11-22T21:10:00Z"), now = Date.parse("2026-12-10T18:00:00Z");
  assert.equal(parseRange(new URL("https://x/"), hs, now).from, hs);
  const r = parseRange(new URL("https://x/?range=7d"), hs, now);
  assert.equal(r.fromDay, "2026-12-04");
  const c = parseRange(new URL("https://x/?from=2026-12-01&to=2026-12-02"), hs, now);
  assert.equal(c.to - c.from, 2 * 86400000);
});
