import test from 'node:test';
import assert from 'node:assert/strict';
import { toFrontendMatch } from '../lib/frontend-adapter.ts';

test('real API matches feed teammate cards without mock identifiers or invented brand attribution', () => {
  const api = { matches: [{ symbol: 'META', why: 'Instagram is Meta Platforms', asset: { id: 'catalog-meta', symbol: 'META', name: 'Meta Platforms', issuer: 'Coinbase on Base', venue: 'defi', tradeable: true, chain: 'base', slug: 'meta-coinbase-tokenized-stock' } }], unavailable: [{ brand: 'Nike', parent: 'Nike' }], source: 'local' };
  const result = toFrontendMatch(api);
  assert.deepEqual(result.available[0], { symbol: 'META', ticker: 'META', version: 'Coinbase token on Base', why: 'Instagram is Meta Platforms', assetId: 'catalog-meta', company: 'Meta Platforms', issuer: 'Coinbase on Base', venue: 'defi', tradeable: true, brand: '' });
  assert.deepEqual(result.unavailable, api.unavailable);
  assert.match(result.spokenSummary, /Meta Platforms/);
});
test('empty results render a useful summary and preserve unavailable brands', () => {
  const result = toFrontendMatch({ matches: [], unavailable: [{ brand: 'Nike', parent: 'Nike' }], source: 'local' });
  assert.deepEqual(result.available, []);
  assert.equal(result.unavailable[0].brand, 'Nike');
  assert.match(result.spokenSummary, /No matching companies/);
});

test('cards lead with the real ticker and a friendly company name', () => {
  const api = { matches: [{ symbol: 'SPOTX', why: 'Spotify Technology is the company behind Spotify', asset: { id: 'a1', symbol: 'SPOTX', name: 'Spotify Technology', issuer: 'Exchange-settled', venue: 'defi', tradeable: true, chain: 'solana', slug: 'spotx-xstock' } },
    { symbol: 'GOOGL', why: 'YouTube is owned by Alphabet', asset: { id: 'a2', symbol: 'GOOGL', name: 'Alphabet Class A', issuer: 'Robinhood Chain', venue: 'defi', tradeable: true, chain: 'robinhood', slug: 'alphabet-robinhood-token' } }], unavailable: [], source: 'local' };
  const [spotify, alphabet] = toFrontendMatch(api).available;
  assert.equal(spotify.ticker, 'SPOT');
  assert.equal(spotify.symbol, 'SPOTX');
  assert.equal(spotify.version, 'xStock on Solana');
  assert.equal(alphabet.company, 'Alphabet');
  assert.match(toFrontendMatch(api).spokenSummary, /Spotify Technology, Alphabet\./);
});
