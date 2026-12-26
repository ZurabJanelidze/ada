// Offline fixtures only. Every signed credential uses a disposable test key.
import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { makeEnv } from './backend-env.mjs';

const origin = 'https://library.example';
const clientId = '123456-ada-test.apps.googleusercontent.com';
const signing = 'RSASSA-PKCS1-v1_5';
const keys = await crypto.subtle.generateKey({
  name: signing, modulusLength: 2048, publicExponent: Uint8Array.of(1,0,1), hash: 'SHA-256'
}, true, ['sign', 'verify']);
const publicKey = { ...await crypto.subtle.exportKey('jwk', keys.publicKey), kid: 'test-key', use: 'sig' };
const base64 = obj => Buffer.from(JSON.stringify(obj)).toString('base64url');
const now = () => Math.floor(Date.now() / 1000);
const sample = { sub: 'sample-identity-123', email: 'fictional@example.invalid', name: 'Private name' };
async function issue(nonce, patch = {}, header = {}) {
  const claims = { iss: 'https://accounts.google.com', aud: clientId, azp: clientId,
    iat: now() - 30, exp: now() + 3600, ...sample, nonce, ...patch };
  const message = base64({ typ: 'JWT', alg: 'RS256', kid: publicKey.kid, ...header }) + '.' + base64(claims);
  const signature = await crypto.subtle.sign(signing, keys.privateKey, Buffer.from(message));
  return message + '.' + Buffer.from(signature).toString('base64url');
}
async function setup(t, client = clientId) {
  // Isolate the in-memory public key cache between tests.
  const worker = (await import('../worker/index.mjs?case=' + encodeURIComponent(t.name))).default;
  const env = { ...makeEnv(), GOOGLE_CLIENT_ID: client };
  t.after(() => env.DB.close());
  const state = { calls: [], failure: false, cache: 'public, max-age=3600', age: '0' };
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    state.calls.push({ url, redirect: options.redirect });
    if (state.redirect) return Response.redirect('https://elsewhere.example/keys', 302);
    if (state.failure) return new Response('Unavailable', { status: 503 });
    return Response.json({ keys: [publicKey] }, { headers: { 'Cache-Control': state.cache, Age: state.age } });
  });
  async function api(path, data, cookie = '', headers = {}) {
    const req = new Request(origin + '/api/' + path, {
      method: data ? 'POST' : 'GET', body: data && JSON.stringify(data),
      headers: { 'Content-Type': 'application/json', Cookie: cookie, Origin: origin, ...headers }
    });
    const res = await worker.fetch(req, env);
    assert.match(res.headers.get('Cache-Control'), /no-store/);
    const setCookie = res.headers.get('Set-Cookie');
    return { status: res.status, setCookie, cookie: setCookie?.split(';')[0], ...await res.json() };
  }
  const config = cookie => api('google/config', undefined, cookie);
  const verify = (credential, cookie, username) => api('google', { credential, username }, cookie);
  return { api, config, verify, state, db: env.DB };
}

test('0002 upgrades an existing password workspace and is safe to apply again', () => {
  const db = new DatabaseSync(':memory:');
  try {
    const migration = name => readFileSync(new URL('../migrations/' + name + '.sql', import.meta.url), 'utf8');
    db.exec(migration('0001_library'));
    db.exec("INSERT INTO accounts VALUES ('person','existing','salt','hash',100000,'now')");
    db.exec("INSERT INTO drafts VALUES ('doc','person','Draft','Theory 1.',1,'now')");
    db.exec(migration('0002_google'));
    db.exec(migration('0002_google'));
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM google_accounts').get().n, 0);
    assert.equal(db.prepare('SELECT username FROM accounts JOIN drafts ON owner=accounts.id').get().username, 'existing');
    assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(), []);
  } finally { db.close(); }
});

test('Google sign-in stays disabled without a client ID', async t => {
  const { config, verify, state } = await setup(t, '');
  const empty = await config();
  assert.equal(empty.clientId, null);
  assert.equal(empty.nonce, undefined);
  assert.equal(empty.setCookie, null);
  assert.equal((await verify('none')).status, 503);
  assert.deepEqual(state.calls, []);
});

test('Google key retrieval rejects redirects before offering a sign-in challenge and can recover', async t => {
  const { config, db, state } = await setup(t);
  state.redirect = true;
  const blocked = await config();
  assert.equal(blocked.status, 503);
  assert.equal(blocked.setCookie, null);
  assert.equal(blocked.nonce, undefined);
  assert.equal(db.prepare('SELECT COUNT(*) n FROM throttle WHERE count=0').first().n, 0);
  assert.deepEqual(state.calls, [{ url: 'https://www.googleapis.com/oauth2/v3/certs', redirect: 'manual' }]);
  state.redirect = false;
  assert.equal((await config()).status, 200);
  assert.equal(state.calls.length, 2);
});

test('Google registration, one-use browser challenge, returning user and private workspace', async t => {
  const { config, api, verify, db, state } = await setup(t);
  const first = await config();
  assert.equal(first.clientId, clientId);
  assert.match(first.setCookie, /^__Host-ada-google=[0-9a-f]{64}; Path=\/; HttpOnly; SameSite=Lax; Max-Age=600; Secure$/);
  assert.match(first.nonce, /^[a-f0-9]{64}$/);
  const tab = await config(first.cookie);
  assert.notEqual(tab.nonce, first.nonce);
  assert.equal(tab.cookie, first.cookie);
  const token = await issue(first.nonce);
  const prompt = await verify(token, first.cookie);
  assert.equal(prompt.needsUsername, true);
  assert.equal(prompt.setCookie, null);
  assert.equal(db.prepare('SELECT count(*) n FROM accounts').first().n, 0);
  assert.equal((await verify(token, first.cookie, 'X')).status, 400);
  const created = await verify(token, first.cookie, 'AdaScholar');
  assert.equal(created.status, 201, created.error);
  assert.equal(created.user.username, 'adascholar');
  assert.deepEqual(Object.keys(created.user).sort(), ['id','username']);
  assert.match(created.cookie, /^__Host-ada=[0-9a-f]{64}$/);
  assert.equal((await verify(token, first.cookie)).status, 401);
  const saved = await api('drafts', { title: 'Lattices', raw: 'Theory 8 (Lattices).' }, created.cookie);
  await api('logout', {}, created.cookie);
  assert.equal((await api('session', undefined, created.cookie)).user, null);
  const second = await issue(tab.nonce, { email: 'changed@example.invalid', iss: 'accounts.google.com' });
  const signed = await verify(second, tab.cookie, 'newname');
  assert.equal(signed.status, 200);
  assert.deepEqual(signed.user, created.user);
  assert.equal((await api('drafts', undefined, signed.cookie)).drafts[0].id, saved.draft.id);
  assert.equal((await api('login', { username: 'adascholar', password: 'a valid passphrase' })).status, 401);
  assert.equal(db.prepare('SELECT count(*) n FROM accounts').first().n, 1);
  assert.match(db.prepare('SELECT subject_hash FROM google_accounts').first().subject_hash, /^[a-f0-9]{64}$/);
  const stored = JSON.stringify(['accounts','sessions','throttle','google_accounts'].map(table =>
    db.prepare('SELECT * FROM ' + table).all().results));
  for (const text of [token, second, first.nonce, first.cookie.split('=')[1], sample.sub, sample.email, sample.name])
    assert.ok(!stored.includes(text));
  assert.deepEqual(state.calls, [{ url: 'https://www.googleapis.com/oauth2/v3/certs', redirect: 'manual' }]);
});

test('no email or username linking and no duplicate identities under concurrent sign-up', async t => {
  const { config, api, verify, db } = await setup(t);
  const password = { username: 'existing', password: 'an existing password' };
  const local = await api('register', password);
  const flow = await config();
  const token = await issue(flow.nonce);
  assert.equal((await verify(token, flow.cookie, 'Existing')).status, 409);
  assert.equal(db.prepare('SELECT count(*) n FROM google_accounts').first().n, 0);
  const races = await Promise.all(['another', 'another_two'].map(name => verify(token, flow.cookie, name)));
  assert.deepEqual(races.map(r => r.status).sort(), [201,401]);
  const google = races.find(r => r.user);
  assert.notEqual(local.user.id, google.user.id);
  assert.equal((await api('login', password)).user.id, local.user.id);
  const other = await config();
  const otherToken = await issue(other.nonce, { sub: 'two' });
  assert.equal((await verify(otherToken, other.cookie)).needsUsername, true);
  assert.equal((await verify(otherToken, other.cookie, google.user.username)).status, 409);
  assert.equal(db.prepare('SELECT count(*) n FROM accounts').first().n, 2);
  assert.equal(db.prepare('SELECT count(*) n FROM google_accounts').first().n, 1);
});

test('origin, nonce, issuer, audience, subject, timestamps and token signature are enforced', async t => {
  const { config, api, verify, db } = await setup(t);
  const flow = await config(), other = await config();
  const token = await issue(flow.nonce);
  const crossOrigin = { Origin: 'https://elsewhere.example' };
  assert.equal((await api('google/config', undefined, '', crossOrigin)).status, 403);
  assert.equal((await api('google', { credential: token }, flow.cookie, crossOrigin)).status, 403);
  assert.equal((await verify(token)).status, 401);
  assert.equal((await verify(token, other.cookie)).status, 401);
  for (const patch of [
    { aud: 'different' }, { azp: 'other' }, { iss: 'unknown' }, { sub: '' }, { sub: 15 },
    { exp: now() }, { iat: now() + 1000 }, { nbf: now() + 1000 }, { nonce: undefined }, { nonce: other.nonce }
  ]) {
    assert.equal((await verify(await issue(flow.nonce, patch), flow.cookie)).status, 401);
  }
  const altered = token.split('.');
  const claims = JSON.parse(Buffer.from(altered[1], 'base64url'));
  altered[1] = base64({ ...claims, sub: 'altered' });
  for (const invalid of ['not-a-token', altered.join('.'), await issue(flow.nonce, {}, { alg: 'none' }),
    await issue(flow.nonce, {}, { kid: 'unknown' })]) {
    assert.equal((await verify(invalid, flow.cookie)).status, 401);
  }
  db.prepare('UPDATE throttle SET expires_at=0 WHERE count=0').run();
  assert.equal((await verify(token, flow.cookie, 'expired')).status, 401);
  assert.equal(db.prepare('SELECT count(*) n FROM accounts').first().n, 0);
});

test('expired key cache requires a fresh successful response from Google', async t => {
  const { config, verify, state } = await setup(t);
  state.age = '3600';
  const flow = await config();
  const token = await issue(flow.nonce);
  assert.equal((await verify(token, flow.cookie)).needsUsername, true);
  assert.equal(state.calls.length, 2);
  state.failure = true;
  assert.equal((await verify(token, flow.cookie, 'member')).status, 503);
  assert.equal(state.calls.length, 3);
  state.failure = false;
  assert.equal((await verify(token, flow.cookie, 'member')).status, 201);
});
