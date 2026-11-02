// Demo-mode safety: with no API keys set, nothing pulls and nothing leaves the machine.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import worker from '../src/worker.ts';

const env = { DB: {} as never, DEV_NO_AUTH: '1', ADMIN_EMAILS: '' } as never;
const post = (path: string, headers: Record<string, string> = {}) => worker.fetch(new Request(`http://local${path}`, { method: 'POST', headers }), env);

test('no keys: ads pulls answer 503 "not set" and make no network call', async () => {
  const real = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = (async () => { calls++; throw new Error('network'); }) as typeof fetch;
  try {
    const r = await post('/api/ads/sync');
    assert.equal(r.status, 503);
    assert.match(((await r.json()) as { error: string }).error, /META_TOKEN is not set/);
    assert.equal(calls, 0);
  } finally { globalThis.fetch = real; }
});

test('no INGEST_TOKEN configured: "Bearer undefined" is not a valid login', async () => {
  const r = await post('/api/pull/meta?funnel=main', { authorization: 'Bearer undefined' });
  assert.equal(r.status, 401);
});
