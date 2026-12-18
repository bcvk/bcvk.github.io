import { siteLang } from './_lib/langs.js';
// The build adds HTML routes to site/_routes.json. Static assets bypass this function.
// www.burak.pm is redirected by a Cloudflare Redirect Rule before it reaches Pages.
const DUPLICATE_HOSTS = new Set(['www.burak.pm', 'burakpm.pages.dev']);
const isDuplicate = (host) => DUPLICATE_HOSTS.has(host) || host.endsWith('.burakpm.pages.dev');

export async function onRequest({ request, next }) {
  const url = new URL(request.url);
  if (isDuplicate(url.hostname)) {
    return Response.redirect('https://burak.pm' + url.pathname + url.search, 301);
  }
  // Old links like /?lang=tr or /?lang=de move to the clean language URLs.
  if (url.pathname === '/' && url.searchParams.has('lang')) {
    const lang = siteLang(url.searchParams.get('lang'));
    url.searchParams.delete('lang');
    url.pathname = lang === 'en' ? '/' : '/' + lang;
    return Response.redirect(url.toString(), 301);
  }
  const res = await next();
  if (url.pathname.startsWith('/api/')) {
    // _headers does not apply to Function responses, so the essentials are set here.
    const out = new Response(res.body, res);
    out.headers.set('X-Robots-Tag', 'noindex');
    out.headers.set('X-Content-Type-Options', 'nosniff');
    out.headers.set('X-Frame-Options', 'DENY');
    out.headers.set('Referrer-Policy', 'no-referrer');
    out.headers.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    if ((out.headers.get('Content-Type') || '').startsWith('text/html')) {
      // Keep the one-time sign-in confirmation page free of injected scripts.
      out.headers.set('Cache-Control', 'private, no-store, no-transform');
      out.headers.set('Content-Security-Policy', "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'; object-src 'none'");
    }
    return out;
  }
  if (res.headers.get('Content-Type')?.startsWith('text/html')) {
    const out = new Response(res.body, res);
    // Cloudflare reads this nonce for its JS detection script after Pages responds.
    // Keep the existing script allowlist and never share the nonce between requests.
    const policy = out.headers.get('Content-Security-Policy');
    if (policy?.includes('script-src ')) {
      const nonce = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(18))));
      out.headers.set('Content-Security-Policy', policy.replace('script-src ', `script-src 'nonce-${nonce}' `));
      out.headers.set('Cache-Control', 'private, no-store');
      out.headers.delete('ETag');
    }
    // The visitor's country rides along as a Server-Timing entry, which the page can read
    // without a cookie. boot.js uses it to pick the language on a first visit.
    const cc = request.cf && /^[A-Z]{2}$/.test(String(request.cf.country)) ? request.cf.country : '';
    if (url.pathname === '/' && cc) out.headers.append('Server-Timing', `cc;desc="${cc}"`);
    return out;
  }
  return res;
}
