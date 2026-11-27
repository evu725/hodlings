import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { seal, unseal, stateMatches, newAuthorization, GMAIL_SCOPE, extractSignals, scanReceiptEmails, senderNames, subjectNames } from '../lib/gmail-core.ts';

const key = '1a'.repeat(32);
const message = (id, subject, from = 'Store <hello@store.example>') => ({ id, payload: { headers: [{ name: 'Subject', value: subject }, { name: 'From', value: from }] } });
// Stand-in for lib/brand-resolver: records what was asked and how.
function fakeResolver(known) {
  const calls = [];
  const resolve = async (names, options = {}) => {
    calls.push({ names, wikidata: options.wikidata !== false });
    return new Map(names.map(name => [name, known[name.toLowerCase()] ?? null]));
  };
  return { resolve, calls };
}
const KNOWN = {
  netflix: { brand: 'Netflix', parent: 'Netflix', symbol: 'NFLX' },
  spotify: { brand: 'Spotify', parent: 'Spotify Technology', symbol: 'SPOTX' },
  hulu: { brand: 'Hulu', parent: 'The Walt Disney Company', symbol: 'DISX' },
  "trader joe's": { brand: "Trader Joe's", parent: 'Aldi Nord', symbol: null },
};

test('encrypted sessions reject tampering, wrong keys, purposes and expiry', () => {
  const session = { accessToken: 'private-token', expiresAt: Date.now() + 60000 };
  const sealed = seal(session, key, 'session');
  assert.ok(!sealed.includes('private-token'));
  assert.deepEqual(unseal(sealed, key, 'session'), session);
  assert.equal(unseal(sealed, '2b'.repeat(32), 'session'), null);
  assert.equal(unseal(sealed, key, 'oauth'), null);
  const bytes = Buffer.from(sealed, 'base64url'); bytes[30] ^= 1;
  assert.equal(unseal(bytes.toString('base64url'), key, 'session'), null);
  assert.equal(unseal(seal({ expiresAt: Date.now() - 1 }, key, 'session'), key, 'session'), null);
  assert.equal(unseal('bad-cookie', key, 'session'), null);
  assert.throws(() => seal(session, 'bad-key', 'session'));
});
test('OAuth asks for read-only online access with state and PKCE', () => {
  const auth = newAuthorization('client', 'http://localhost:3000/api/gmail/callback');
  const url = new URL(auth.url);
  assert.equal(url.origin, 'https://accounts.google.com');
  assert.equal(url.searchParams.get('scope'), GMAIL_SCOPE);
  assert.equal(url.searchParams.get('access_type'), 'online');
  assert.equal(url.searchParams.get('code_challenge_method'), 'S256');
  assert.equal(url.searchParams.get('code_challenge'), createHash('sha256').update(auth.verifier).digest('base64url'));
  assert.ok(stateMatches(auth.state, url.searchParams.get('state')));
  assert.ok(!stateMatches(auth.state, null));
  assert.ok(!stateMatches(auth.state, 'forged-state'));
  assert.notEqual(newAuthorization('client', 'http://localhost').state, auth.state);
});

test('sender names come from company domains, never personal mailboxes or people', () => {
  assert.deepEqual(senderNames('Spotify <no-reply@spotify.com>'), ['Spotify', 'spotify']);
  assert.deepEqual(senderNames('"Uber Receipts" <noreply@uber.com>'), ['Uber', 'uber']);
  assert.deepEqual(senderNames('Amazon.co.uk <auto-confirm@amazon.co.uk>'), ['Amazon.co.uk', 'amazon']);
  assert.deepEqual(senderNames('Hulu <hulu@email.hulu.com>'), ['Hulu', 'hulu']);
  assert.deepEqual(senderNames('Jane Doe <jane@smallshop.com>'), ['smallshop']);
  assert.deepEqual(senderNames('Me <someone@gmail.com>'), []);
  assert.deepEqual(senderNames('someone@icloud.com'), []);
  assert.deepEqual(senderNames(''), []);
});
test('subject names drop generic receipt words', () => {
  assert.deepEqual(subjectNames('Your Spotify receipt'), ['Spotify']);
  assert.deepEqual(subjectNames('Netflix invoice #12345'), ['Netflix']);
  assert.deepEqual(subjectNames('Order confirmation'), []);
});
test('signals require receipt subjects, count once per message, and keep subjects local', async () => {
  const { resolve, calls } = fakeResolver(KNOWN);
  const signals = await extractSignals([
    message('1', 'Your Netflix receipt'), message('1', 'Your Netflix receipt'),
    message('2', 'Netflix subscription renewal', 'Netflix <info@netflix.com>'),
    message('3', 'Netflix news', 'Netflix <info@netflix.com>'),
    message('4', 'Your receipt', 'Hulu <hulu@email.hulu.com>'),
    message('5', 'Your receipt', "Trader Joe's <receipts@traderjoes.com>"),
    message('6', 'Spotify invoice', 'Me <me@gmail.com>'),
  ], resolve);
  assert.deepEqual(signals.map(s => [s.brand, s.receiptCount]), [['Netflix', 2], ['Hulu', 1], ['Spotify', 1]]);
  const local = calls.find(c => !c.wikidata), remote = calls.find(c => c.wikidata);
  assert.ok(local.names.includes('Spotify') && local.names.includes('Netflix'));
  assert.ok(!remote.names.some(name => /gmail|me@|news/i.test(name)));
  assert.ok(!remote.names.includes('Spotify'), 'subject words are never sent for remote lookup');
});
test('brands outside the catalog are kept with their parent company', async () => {
  const { resolve } = fakeResolver({ ...KNOWN, traderjoes: KNOWN["trader joe's"] });
  const signals = await extractSignals([message('1', 'Your receipt', "Trader Joe's <receipts@traderjoes.com>")], resolve);
  assert.deepEqual(signals, [{ brand: "Trader Joe's", parent: 'Aldi Nord', symbol: null, receiptCount: 1 }]);
});
test('scan requests only From and Subject headers, deduplicates IDs and indicates truncation', async () => {
  const urls = [];
  const fetcher = async (input, options) => {
    const url = new URL(input); urls.push(url);
    assert.equal(options.headers.Authorization, 'Bearer test-token');
    assert.equal(options.cache, 'no-store');
    assert.ok(options.signal);
    if (url.pathname.endsWith('/messages')) {
      assert.equal(url.searchParams.get('maxResults'), '50');
      assert.match(url.searchParams.get('q'), /newer_than:90d/);
      return Response.json({ messages: [{ id: '1' }, { id: '1' }, { id: '2' }], nextPageToken: 'not-fetched' });
    }
    assert.equal(url.searchParams.get('format'), 'metadata');
    assert.deepEqual(url.searchParams.getAll('metadataHeaders'), ['From', 'Subject']);
    assert.equal(url.searchParams.get('fields'), 'id,payload/headers');
    return Response.json(message(url.pathname.split('/').at(-1), 'Netflix receipt'));
  };
  const result = await scanReceiptEmails('test-token', fakeResolver(KNOWN).resolve, fetcher);
  assert.equal(urls.length, 3);
  assert.equal(result.scannedCount, 2);
  assert.equal(result.truncated, true);
  assert.equal(result.signals[0].receiptCount, 2);
  assert.ok(!JSON.stringify(result).includes('Subject'));
});
test('scan caps messages at 50 even with an oversized provider list', async () => {
  let reads = 0;
  const fetcher = async input => {
    const url = new URL(input);
    if (url.pathname.endsWith('/messages')) return Response.json({ messages: Array.from({ length: 60 }, (_, i) => ({ id: `${i}` })) });
    reads++;
    return Response.json(message(url.pathname.split('/').at(-1), 'Netflix receipt'));
  };
  assert.equal((await scanReceiptEmails('test-token', fakeResolver(KNOWN).resolve, fetcher)).scannedCount, 50);
  assert.equal(reads, 50);
});
test('no results, revoked access and partial provider errors are handled explicitly', async () => {
  const { resolve } = fakeResolver(KNOWN);
  assert.deepEqual((await scanReceiptEmails('test', resolve, async () => Response.json({}))).signals, []);
  await assert.rejects(scanReceiptEmails('test', resolve, async () => new Response('private error', { status: 401 })), error => error.code === 'RECONNECT_REQUIRED' && !error.message.includes('private'));
  await assert.rejects(scanReceiptEmails('test', resolve, async input => new URL(input).pathname.endsWith('/messages') ? Response.json({ messages: [{ id: '1' }] }) : new Response('private', { status: 503 })), error => error.code === 'GOOGLE_UNAVAILABLE');
});
