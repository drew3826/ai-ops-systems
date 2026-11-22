// Demo-mode safety: with no GHL key the scheduled job logs a skip and calls nothing.
import { test } from "node:test";
import assert from "node:assert/strict";
import worker from "../src/worker.js";

test("no GHL_TOKEN: scheduled run is logged as skipped and makes no network call", async () => {
  const rows = [];
  const env = { DB: { prepare: () => ({ bind: (...a) => ({ run: async () => rows.push(a) }) }) } };
  const real = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async () => { calls++; throw new Error("network"); };
  const pending = [];
  try {
    await worker.scheduled({}, env, { waitUntil: (p) => pending.push(p) });
    await Promise.all(pending);
  } finally { globalThis.fetch = real; }
  assert.equal(calls, 0);
  assert.equal(rows.length, 1);
  assert.match(rows[0][2], /GHL_TOKEN is not set/);
});
