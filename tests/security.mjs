// Run with node --test tests/security.mjs. No network, real tokens or D1 required.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readJson, cached, json, SITE } from '../functions/_lib/http.js';
import { verifyTurnstile } from '../functions/_lib/turnstile.js';
import { onRequest as admin } from '../functions/api/admin/[[route]].js';
import { sha256 } from '../functions/_lib/crypto.js';

const post = (body, type = 'application/json', path = '/api/contact', headers = {}) =>
  new Request(SITE + path, { method: 'POST', body, duplex: 'half',
    headers: { Origin: SITE, 'Content-Type': type, ...headers } });

test('accepts split UTF-8 exactly at the byte limit, rejects one extra byte', async () => {
  const data = { msg: 'Çorum 🌐' };
  const bytes = new TextEncoder().encode(JSON.stringify(data));
  const stream = () => new ReadableStream({
    start(c) { for (const byte of bytes) c.enqueue(Uint8Array.of(byte)); c.close(); }
  });
  assert.deepEqual(await readJson(post(stream(), 'application/json; charset=utf-8'), bytes.length), data);
  assert.equal(await readJson(post(stream()), bytes.length - 1), null);
});

test('stops reading an oversized stream even if the header understates its size', async () => {
  let cancelled = false;
  const stream = new ReadableStream({
    pull(c) { c.enqueue(new Uint8Array(20)); },
    cancel() { cancelled = true; }
  });
  const req = post(stream, 'application/json', '/api/contact', { 'Content-Length': '2' });
  assert.equal(await readJson(req, 30), null);
  assert.equal(cancelled, true);
});

test('JSON writes require valid UTF-8, JSON media type and an object', async () => {
  for (const body of ['null', '[]', '{}x', '', '"abc"', Uint8Array.of(123,34,255,34,58,49,125)]) {
    assert.equal(await readJson(post(body)), null);
  }
  assert.equal(await readJson(post('{}', 'text/plain')), null);
  assert.deepEqual(await readJson(post('{}')), {});
});

test('Turnstile binds every form to the production host even with a test flag', async (t) => {
  const env = { TURNSTILE_SECRET: 'stub', TURNSTILE_TEST: 'true' };
  const req = new Request(SITE);
  let result, status = 200;
  t.mock.method(globalThis, 'fetch', async () => Response.json(result, { status }));
  const check = (request = req, action = 'contact') => verifyTurnstile(env, 'stub', request, action);
  for (const action of ['admin', 'song', 'contact']) {
    result = { success: true, action, hostname: 'burak.pm' };
    assert.equal(await check(req, action), true);
    assert.equal(await check(req, 'another'), false);
  }
  status = 503;
  assert.equal(await check(), false);
  status = 200;
  for (const hostname of [undefined, 'localhost', 'other.example', 'example.com']) {
    result = { success: true, action: 'contact', hostname };
    assert.equal(await check(), false);
  }
  const local = new Request('http://localhost:8080');
  assert.equal(await check(local), true);
  env.TURNSTILE_TEST = 'false';
  assert.equal(await check(local), false);
});

const form = (data, origin = SITE) => post(data, 'application/x-www-form-urlencoded', '/api/admin/verify', { Origin: origin });
const token = 'A'.repeat(43);
test('rejects malformed sign-in forms before consuming a link', async () => {
  const env = { ADMIN_SESSION_KEY: 'stub', DB: {} };
  for (const request of [form('t=bad'), form('t=' + token + '&t=' + token),
    form('t=' + token + '&extra=' + 'x'.repeat(512)), post('t=' + token, 'text/plain', '/api/admin/verify')]) {
    assert.equal((await admin({ request, env })).status, 400);
  }
  assert.equal((await admin({ request: form('t=' + token, 'https://other.example'), env })).status, 403);
});

test('one-use link, session and malformed admin mutation with a fake database', async () => {
  let used = false;
  const hash = await sha256(token);
  const DB = { prepare(sql) {
    return { bind(...values) {
      return {
        first: async () => null,
        async run() {
          if (sql.startsWith('UPDATE admin_links')) {
            assert.equal(values[1], hash);
            const changes = used ? 0 : 1;
            used = true;
            return { meta: { changes } };
          }
          assert.match(sql, /^INSERT INTO security_log/);
        }
      };
    } };
  } };
  const env = { ADMIN_SESSION_KEY: 'stub', DB };
  const login = () => admin({ env, request: form('t=' + token, 'null') });
  const res = await login();
  assert.equal(res.status, 303);
  assert.equal((await login()).status, 400);
  const cookie = res.headers.get('Set-Cookie').split(';')[0];
  const me = Cookie => admin({ env, request: new Request(SITE + '/api/admin/me', { headers: { Cookie } }) });
  assert.equal((await me(cookie)).status, 200);
  assert.equal((await me(cookie + '.extra')).status, 401);
  const request = post('{', 'application/json', '/api/admin/logout', { Cookie: cookie });
  assert.equal((await admin({ env, request })).status, 400);
});

test('cache hits keep the internal TTL out of browser responses', async (t) => {
  const saved = Object.getOwnPropertyDescriptor(globalThis, 'caches');
  t.after(() => { if (saved) Object.defineProperty(globalThis, 'caches', saved); else delete globalThis.caches; });
  let copy, count = 0;
  globalThis.caches = { default: { match: async () => copy?.clone(), put: async (_, r) => { copy = r; } } };
  const get = () => cached({ waitUntil() {} }, '/__cache/test', 15, () => json({ n: ++count }));
  for (const response of [await get(), await get()]) {
    assert.equal(response.headers.get('Cache-Control'), 'no-store');
    assert.deepEqual(await response.json(), { n: 1 });
  }
  assert.equal(copy.headers.get('Cache-Control'), 'public, max-age=15');
});
