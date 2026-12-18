// Small response and request helpers shared by every endpoint.

export const SITE = 'https://burak.pm';
const LOCAL = /^(localhost|127\.0\.0\.1)$/;

export function json(body, status = 200, cache = 'no-store', extra = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': cache, ...extra }
  });
}

// Cross site posts are refused. A missing Origin (curl, some privacy tools) is allowed
// because every write is also behind Turnstile or a signed session.
export function badOrigin(request) {
  const origin = request.headers.get('Origin');
  if (!origin) return false;
  if (origin === SITE) return false;
  // Local development only: the page and the request are both on this machine.
  const self = new URL(request.url);
  return !(LOCAL.test(self.hostname) && origin === self.origin);
}

export const isJson = (request) => /^application\/json\s*(;|$)/i.test(request.headers.get('Content-Type') || '');

// Content-Length can be absent. Bound the actual bytes before decoding UTF-8.
export async function readText(request, max) {
  if (!request.body || Number(request.headers.get('Content-Length')) > max) return null;
  const reader = request.body.getReader();
  try {
    const buf = new Uint8Array(max);
    let size = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value.byteLength > max - size) {
        reader.cancel().catch(() => {});
        return null;
      }
      buf.set(value, size);
      size += value.byteLength;
    }
    return new TextDecoder('utf-8', { fatal: true }).decode(buf.subarray(0, size));
  } catch {
    return null;
  } finally {
    reader.releaseLock();
  }
}

export async function readJson(request, max = 16_000) {
  if (!isJson(request)) return null;
  const text = await readText(request, max);
  if (!text) return null;
  try {
    const d = JSON.parse(text);
    return d && typeof d === 'object' && !Array.isArray(d) ? d : null;
  } catch {
    return null;
  }
}

// Removes control characters and squeezes whitespace. Keeps letters from every script.
export function clean(value, max, { multiline = false } = {}) {
  let s = String(value ?? '');
  s = multiline ? s.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').replace(/\r\n?/g, '\n')
    : s.replace(/[\u0000-\u001F\u007F]/g, ' ').replace(/\s+/g, ' ');
  return s.trim().slice(0, max);
}

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// Serves a GET from the edge cache for `ttl` seconds, keyed on a fixed URL.
// Only 200s are cached unless `any` is set (health caches failures too, so it cannot be hammered).
export async function cached(ctx, key, ttl, make, { any = false } = {}) {
  const cache = caches.default;
  const req = new Request(SITE + key);
  const hit = await cache.match(req);
  if (hit) {
    // The TTL belongs to the internal cache. Keep the same browser policy on hits and misses.
    const out = new Response(hit.body, hit);
    out.headers.set('Cache-Control', 'no-store');
    return out;
  }
  const res = await make();
  if (res.status === 200 || any) {
    const copy = new Response(res.clone().body, res);
    copy.headers.set('Cache-Control', `public, max-age=${ttl}`);
    ctx.waitUntil(cache.put(req, copy));
  }
  return res;
}
