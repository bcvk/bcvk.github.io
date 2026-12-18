// Cloudflare Turnstile check. Besides "success" it also requires the token to have been
// issued on this site and for the expected form, so a token from another page is useless.
import { SITE } from './http.js';

export async function verifyTurnstile(env, token, request, action) {
  if (!env.TURNSTILE_SECRET || typeof token !== 'string' || !token || token.length > 2048) return false;
  const url = new URL(request.url);
  const local = url.hostname === 'localhost' || url.hostname === '127.0.0.1';
  if (!action || (!local && url.origin !== SITE)) return false;
  const form = new FormData();
  form.append('secret', env.TURNSTILE_SECRET);
  form.append('response', token);
  const ip = request.headers.get('CF-Connecting-IP');
  if (ip) form.append('remoteip', ip);
  try {
    const r = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST', body: form, signal: AbortSignal.timeout(8000)
    });
    if (!r.ok) return false;
    const d = await r.json();
    if (d.success !== true) return false;
    // Cloudflare's always passing test keys report "example.com"; real keys report the site host.
    if (local && ['1', 'true', true].includes(env.TURNSTILE_TEST) && d.hostname === 'example.com') return true;
    return d.hostname === url.hostname && d.action === action;
  } catch {
    return false;
  }
}
