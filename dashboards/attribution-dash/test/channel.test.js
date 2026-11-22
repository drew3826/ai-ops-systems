import { test } from "node:test";
import assert from "node:assert/strict";
import { channelOf } from "../src/channel.js";
import { toRow } from "../src/worker.js";

const c = (t) => channelOf(t)[0];

test("paid clicks", () => {
  assert.equal(c({ gclid: "x" }), "google_paid");
  assert.equal(c({ gbraid: "x", referrer_host: "www.google.com" }), "google_paid");
  assert.equal(c({ utm_source: "ig", utm_medium: "paid", fbclid: "x" }), "meta_paid");
  assert.equal(c({ utm_source: "fb", utm_medium: "paid" }), "meta_paid");
  assert.equal(c({ msclkid: "x" }), "bing_paid");
});

test("fbclid alone is organic Meta, not paid", () => {
  assert.deepEqual(channelOf({ fbclid: "x", referrer_host: "l.instagram.com" }), ["organic_social", "instagram"]);
  assert.deepEqual(channelOf({ fbclid: "x" }), ["organic_social", "meta"]);
});

test("utm campaigns", () => {
  assert.equal(c({ utm_source: "instagram", utm_medium: "bio" }), "organic_social");
  assert.equal(c({ utm_source: "ghl", utm_medium: "email" }), "email");
  assert.equal(c({ utm_source: "partner" }), "campaign_other");
});

test("referrers", () => {
  assert.equal(c({}), "direct");
  assert.equal(c({ referrer_host: "www.example.com" }), "internal");
  assert.equal(c({ referrer_host: "www.google.com" }), "organic_search");
  assert.equal(c({ referrer_host: "www.google.co.uk" }), "organic_search");
  assert.equal(c({ referrer_host: "chatgpt.com" }), "ai_search");
  assert.equal(c({ referrer_host: "m.facebook.com" }), "organic_social");
  assert.equal(c({ referrer_host: "someblog.com" }), "referral");
});

test("toRow lowercases utms and trims", () => {
  const r = toRow({ vid: "11111111-1111-4111-8111-111111111111", env: "live", utm_source: "IG", utm_medium: "Paid", path: "/" });
  assert.equal(r.channel, "meta_paid");
  assert.equal(r.utm_source, "ig");
  assert.equal(r.env, "live");
  assert.equal(r.gclid, null);
});
