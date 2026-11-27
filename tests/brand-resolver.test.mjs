import test from 'node:test';
import assert from 'node:assert/strict';
import { baseTicker, buildCatalogIndex, matchCatalogName, brandCandidates, normalizeName } from '../lib/brand-resolver.ts';

const asset = (symbol, name, slug, chain = 'solana') => ({ symbol, name, slug, chain, id: symbol, venue: 'defi', address: null, tradeable: true, is_active: true, status: 'active', icon: '', issuer: '' });

test('base tickers strip the tokenized-version suffix', () => {
  assert.equal(baseTicker(asset('SPOTX', 'Spotify Technology', 'spotx-xstock')), 'SPOT');
  assert.equal(baseTicker(asset('ABBVx', 'AbbVie xStock', 'abbvx-xstock')), 'ABBV');
  assert.equal(baseTicker(asset('AMZNON', 'Amazon', 'amazon-ondo-tokenized')), 'AMZN');
  assert.equal(baseTicker(asset('AAPLC', 'Apple', 'apple-coinbase-tokenized-stock', 'base')), 'AAPL');
  assert.equal(baseTicker(asset('NFLX', 'Netflix', 'netflix-robinhood-token', 'robinhood')), 'NFLX');
  assert.equal(baseTicker(asset('BAX', 'Boeing', 'bax-xstock')), 'BA');
});

const index = buildCatalogIndex([
  asset('NFLXX', 'Netflix', 'nflxx-xstock'), asset('NFLX', 'Netflix', 'netflix-robinhood-token', 'robinhood'),
  asset('SPOTX', 'Spotify Technology', 'spotx-xstock'), asset('AALX', 'American Airlines', 'aalx-xstock'),
  asset('AXPX', 'American Express', 'axpx-xstock'), asset('TGTX', 'Target', 'tgtx-xstock'),
  asset('DISX', 'The Walt Disney', 'disx-xstock'), asset('SAICX', 'Science Applications International', 'saicx-xstock'),
]);

test('catalog index keeps the most familiar version of each company', () => {
  assert.equal(index.byTicker.get('NFLX').symbol, 'NFLX');
  assert.equal(index.byTicker.get('SPOT').symbol, 'SPOTX');
});
test('catalog names match exactly or by a unique prefix', () => {
  assert.equal(matchCatalogName(index, 'netflix').symbol, 'NFLX');
  assert.equal(matchCatalogName(index, 'Spotify').symbol, 'SPOTX');
  assert.equal(matchCatalogName(index, 'American Airlines').symbol, 'AALX');
  assert.equal(matchCatalogName(index, 'American'), null, 'ambiguous prefixes match nothing');
  assert.equal(matchCatalogName(index, 'Walt Disney').symbol, 'DISX');
  assert.equal(matchCatalogName(index, 'x'), null);
  assert.equal(matchCatalogName(index, 'Science'), null, 'one word of a three-word name is too weak');
  assert.equal(matchCatalogName(index, 'Science', true).symbol, 'SAICX', 'loose mode is for names known to be listed companies');
});
test('names normalize punctuation used by brands', () => {
  assert.equal(normalizeName("McDonald's"), 'mcdonalds');
  assert.equal(normalizeName('e.l.f.'), 'elf');
  assert.equal(normalizeName('AT&T'), 'at&t');
  assert.equal(normalizeName('LVMH Moët Hennessy'), normalizeName('LVMH Moet Hennessy'));
});
test('free-text candidates skip everyday words and break at punctuation', () => {
  const names = brandCandidates('I take the subway, ride Uber, pay with Venmo and shop at Whole Foods').map(c => c.text);
  assert.ok(names.includes('Uber') && names.includes('Venmo') && names.includes('Whole Foods') && names.includes('subway'));
  assert.ok(!names.some(name => /^(I|take|the|ride|pay|with|and|shop|at)$/i.test(name)));
  assert.ok(!names.includes('Uber pay') && !names.includes('Uber Venmo'));
  assert.ok(names.indexOf('Whole Foods') < names.indexOf('Whole'), 'longer phrases are tried first');
});
test('brands selected from Gmail are taken whole', () => {
  const names = brandCandidates('I watch Netflix\nAdditional brands I selected: Trader Joe\'s, Spotify.').map(c => c.text);
  assert.deepEqual(names.slice(0, 2), ["Trader Joe's", 'Spotify']);
  assert.ok(names.includes('Netflix') && !names.some(n => /selected|additional/i.test(n)));
});
