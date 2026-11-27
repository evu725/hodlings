import test from 'node:test';
import assert from 'node:assert/strict';
import { baseTicker, versionLabel, friendlyCompany } from '../lib/tickers.ts';

test('version labels describe each tokenized version in plain English', () => {
  assert.equal(versionLabel({ symbol: 'NFLX', chain: 'robinhood', slug: 'netflix-robinhood-token' }), 'Robinhood Chain token');
  assert.equal(versionLabel({ symbol: 'SPOTX', chain: 'solana', slug: 'spotx-xstock' }), 'xStock on Solana');
  assert.equal(versionLabel({ symbol: 'AMZNON', chain: 'solana', slug: 'amazon-ondo-tokenized' }), 'Ondo token on Solana');
  assert.equal(versionLabel({ symbol: 'AAPLC', chain: 'base', slug: 'apple-coinbase-tokenized-stock' }), 'Coinbase token on Base');
  assert.equal(versionLabel({ symbol: 'ZZZ', chain: null, issuer: 'Exchange-settled' }), 'Exchange-settled');
});
test('foreign listings keep their exchange suffix', () => {
  assert.equal(baseTicker({ symbol: 'MC.FRX', chain: 'solana', slug: 'mc-frx-xstock' }), 'MC.FR');
});
test('company names drop share-class and legal suffixes', () => {
  assert.equal(friendlyCompany('Alphabet Class A'), 'Alphabet');
  assert.equal(friendlyCompany('AbbVie xStock'), 'AbbVie');
  assert.equal(friendlyCompany('Netflix, Inc.'), 'Netflix');
  assert.equal(friendlyCompany('Meta Platforms'), 'Meta Platforms');
});
