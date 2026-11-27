import test from 'node:test';
import assert from 'node:assert/strict';
import { tiingoSymbol, parseTiingo, dailyPrices } from '../lib/prices.ts';

test('tickers map to Tiingo symbols; foreign listings are skipped', () => {
  assert.equal(tiingoSymbol('spot'), 'SPOT');
  assert.equal(tiingoSymbol('BRK.B'), 'BRK-B');
  assert.equal(tiingoSymbol('MC.FR'), null);
  assert.equal(tiingoSymbol('../etc'), null);
});
test('Tiingo rows become sorted daily closes; bad rows are dropped', () => {
  const points = parseTiingo([
    { date: '2025-10-07T00:00:00.000Z', close: 410, adjClose: 409 },
    { date: '2025-10-06T00:00:00.000Z', close: 400, adjClose: 399 },
    { date: 'oops', close: 1 }, { date: '2025-10-08T00:00:00.000Z', close: 0 },
  ]);
  assert.deepEqual(points, [{ date: '2025-10-06', close: 400, adj: 399 }, { date: '2025-10-07', close: 410, adj: 409 }]);
  assert.deepEqual(parseTiingo({ detail: 'error' }), []);
});
test('the key is required, sent as a header, and never put in the URL', async () => {
  delete process.env.TIINGO_API_KEY;
  await assert.rejects(dailyPrices('AAPL'), error => error.code === 'NOT_CONFIGURED');
  process.env.TIINGO_API_KEY = 'test-key';
  let seen;
  const fetcher = async (url, options) => { seen = { url: String(url), auth: options.headers.Authorization }; return Response.json([{ date: '2025-10-06T00:00:00.000Z', close: 1, adjClose: 1 }]); };
  const points = await dailyPrices('ZZTEST', fetcher, new Date('2026-11-26T00:00:00Z'));
  assert.equal(points.length, 1);
  assert.match(seen.url, /\/tiingo\/daily\/ZZTEST\/prices\?startDate=2025-/);
  assert.ok(!seen.url.includes('test-key'));
  assert.equal(seen.auth, 'Token test-key');
  await assert.rejects(dailyPrices('ZZNONE', async () => new Response('{}', { status: 404 })), error => error.code === 'UNKNOWN_TICKER');
  await assert.rejects(dailyPrices('ZZDOWN', async () => new Response('', { status: 500 })), error => error.code === 'UNAVAILABLE');
  delete process.env.TIINGO_API_KEY;
});
