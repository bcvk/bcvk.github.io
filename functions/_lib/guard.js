// Spam filters and the security log shown in the admin panel.
//
// The log keeps what happened, where (country only) and when. No IP address, no visitor code
// and no message text is stored in it, and entries are deleted after 90 days.

const KINDS = new Set([
  'honeypot', 'too_fast', 'captcha', 'rate', 'origin', 'spam',
  'login_request', 'login_ok', 'login_bad_link', 'login_denied', 'logout'
]);

const countryOf = (request) => (request && request.cf && /^[A-Z]{2}$/.test(String(request.cf.country)) ? String(request.cf.country) : null);

// Browser and system in two words, for the sign-in history ("Chrome · Windows").
export function deviceOf(request) {
  const ua = (request && request.headers.get('User-Agent')) || '';
  const b = /Edg\//.test(ua) ? 'Edge' : /OPR\//.test(ua) ? 'Opera' : /Firefox\//.test(ua) ? 'Firefox' : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : 'Başka';
  const o = /iPhone|iPad/.test(ua) ? 'iOS' : /Android/.test(ua) ? 'Android' : /Windows/.test(ua) ? 'Windows' : /Mac OS X/.test(ua) ? 'macOS' : /Linux/.test(ua) ? 'Linux' : 'bilinmiyor';
  return `${b} · ${o}`;
}

export async function logSecurity(env, request, kind, route, detail = null) {
  if (!env.DB || !KINDS.has(kind)) return;
  try {
    await env.DB.prepare('INSERT INTO security_log (at, kind, route, country, detail) VALUES (?1, ?2, ?3, ?4, ?5)')
      .bind(Date.now(), kind, String(route || '').slice(0, 40), countryOf(request), detail ? String(detail).slice(0, 120) : null).run();
  } catch (e) { /* logging is best effort; the table may not exist yet */ }
}

// Disposable inbox providers that show up in form spam. Kept short on purpose.
const THROWAWAY = new Set([
  'mailinator.com', 'guerrillamail.com', 'guerrillamail.net', 'sharklasers.com', '10minutemail.com', 'temp-mail.org',
  'tempmail.com', 'tempmail.net', 'yopmail.com', 'yopmail.net', 'trashmail.com', 'getnada.com', 'dispostable.com',
  'maildrop.cc', 'mintemail.com', 'throwawaymail.com', 'fakeinbox.com', 'emailondeck.com', 'mohmal.com', 'tempail.com',
  'mail.tm', 'moakt.com', 'spamgourmet.com', 'mailnesia.com', 'burnermail.io', 'tmpmail.org', 'tmail.ws', 'emltmp.com'
]);

// Phrases from bulk outreach and scam spam, in the languages the site speaks most.
const PHRASES = [
  /\bseo\s+(services?|package|agency|expert)/i, /\bback\s?links?\b/i, /\bguest\s+post/i, /\bdomain\s+authority\b/i,
  /\b(casino|betting|bahis|kumar|slot\s+machine|viagra|cialis|porn|escort)\b/i, /\bcrypto(currency)?\s+(invest|signal|profit)/i,
  /\b(bitcoin|usdt|forex)\b.*\b(profit|invest|earn|kazan)/i, /\bloan\s+offer\b/i, /\bwhatsapp\s*:?\s*\+?\d{6,}/i,
  /\b(increase|boost)\s+(your\s+)?(traffic|sales|ranking)/i, /\bfirst\s+page\s+(of|on)\s+google\b/i,
  /\bwebsite\s+(redesign|development)\s+(services?|offer)/i, /\bunsubscribe\b/i, /\bclick\s+here\b/i
];

const LINK = /\b(?:https?:\/\/|www\.)\S+|\[url=|<a\s+href/gi;

// Returns a short reason when a message looks like spam, otherwise null.
export function spamReason({ name = '', email = '', body = '' }) {
  const domain = email.split('@')[1] ? email.split('@')[1].toLowerCase() : '';
  if (THROWAWAY.has(domain)) return 'tek kullanımlık mail adresi';
  if (/https?:|www\.|\.(com|net|ru|xyz|top|io)\b/i.test(name)) return 'isimde bağlantı';
  const links = (body.match(LINK) || []).length;
  if (links > 2) return `${links} bağlantı`;
  if (/\[url=|<a\s+href/i.test(body)) return 'HTML ya da BBCode bağlantı';
  const hit = PHRASES.find((re) => re.test(body) || re.test(name));
  if (hit) return 'reklam ya da dolandırıcılık kalıbı';
  const letters = body.replace(/[^\p{L}]/gu, '');
  if (letters.length > 40 && letters === letters.toUpperCase() && letters !== letters.toLowerCase()) return 'tamamı büyük harf';
  if (body.length > 30 && !/[\s]/.test(body)) return 'boşluksuz metin';
  return null;
}

// A form that was submitted faster than a person can type is a script. Old pages that do not
// send the timing (ft = 0 or missing) are let through and still face Turnstile.
export const tooFast = (ft, min = 2500) => Number.isFinite(Number(ft)) && Number(ft) > 0 && Number(ft) < min;
