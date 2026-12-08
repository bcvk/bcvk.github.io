// Live App Store details for Minik Kalp (rating, version, last update), for the app card.
// Apple's public lookup API needs no key. Cached at the edge for six hours per storefront.
import { json, cached } from '../_lib/http.js';

const APP_ID = '6822743838';
const STOREFRONTS = new Set(['tr', 'us']);

async function load(country) {
  try {
    const r = await fetch(`https://itunes.apple.com/lookup?id=${APP_ID}&country=${country}&entity=software`, {
      headers: { Accept: 'application/json', 'User-Agent': 'burak.pm app card (+https://burak.pm)' },
      cf: { cacheTtl: 3600, cacheEverything: true }
    });
    // Failures answer 200 with ok:false: the card simply keeps its static text.
    if (!r.ok) return json({ ok: false, reason: 'upstream', status: r.status });
    const d = await r.json();
    const app = d && d.results && d.results[0];
    if (!app) return json({ ok: false, reason: 'missing' });
    const icon = String(app.artworkUrl512 || app.artworkUrl100 || '');
    return json({
      ok: true,
      name: String(app.trackName || ''),
      rating: typeof app.averageUserRating === 'number' ? Math.round(app.averageUserRating * 10) / 10 : null,
      ratings: Number.isFinite(app.userRatingCount) ? app.userRatingCount : 0,
      version: String(app.version || ''),
      updated: String(app.currentVersionReleaseDate || ''),
      icon: /^https:\/\/[a-z0-9-]+\.mzstatic\.com\//.test(icon) ? icon : '',
      url: `https://apps.apple.com/${country === 'tr' ? 'tr/' : ''}app/id${APP_ID}`
    });
  } catch (e) {
    return json({ ok: false, reason: 'error', message: String(e && e.message || e).slice(0, 120) });
  }
}

export async function onRequestGet(ctx) {
  const c = new URL(ctx.request.url).searchParams.get('country');
  const country = STOREFRONTS.has(c) ? c : 'us';
  return cached(ctx, `/__cache/app-store-${country}`, 21600, () => load(country));
}
