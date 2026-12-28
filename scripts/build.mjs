// Build for Cloudflare Pages: copies site/ to dist/ and generates every page as real HTML,
// one set per language, for search engines, AI crawlers and link previews.
//   /                          English home     /tr, /de, /es ...           home in that language
//   /projects                  English list     /tr/projeler, /de/projects  list in that language
//   /projects/<slug>           English project  /tr/projeler/<slugTr>, /de/projects/<slug>
//   sitemap.xml, llms.txt, llms-full.txt
// Copy lives in site/i18n/<lang>.json (English is the fallback for any missing key) and
// project structure in site/i18n/_projects.json. Asset links get a content hash (?v=...)
// so the one year cache in _headers is safe. No dependencies: `node scripts/build.mjs`.
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execSync } from 'node:child_process';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC = path.join(ROOT, 'site');
const OUT = path.join(ROOT, 'dist');
const SITE = 'https://burak.pm';
const ME = `${SITE}/#burak`;
const TODAY = new Date().toISOString().slice(0, 10);
const APP_ID = '6822743838';
const APP_COUNTRIES = 26;

/* ------------------------------------------------------------------ languages */
// hl: the BCP 47 tag used in lang and hreflang. Order is the order of the language menu.
const ALL_LANGS = [
  { code: 'en', hl: 'en', name: 'English', og: 'en_US' },
  { code: 'tr', hl: 'tr', name: 'Türkçe', og: 'tr_TR' },
  { code: 'de', hl: 'de', name: 'Deutsch', og: 'de_DE' },
  { code: 'es', hl: 'es', name: 'Español', og: 'es_ES' },
  { code: 'fr', hl: 'fr', name: 'Français', og: 'fr_FR' },
  { code: 'pt', hl: 'pt-BR', name: 'Português', og: 'pt_BR' },
  { code: 'it', hl: 'it', name: 'Italiano', og: 'it_IT' },
  { code: 'nl', hl: 'nl', name: 'Nederlands', og: 'nl_NL' },
  { code: 'pl', hl: 'pl', name: 'Polski', og: 'pl_PL' },
  { code: 'ru', hl: 'ru', name: 'Русский', og: 'ru_RU' },
  { code: 'uk', hl: 'uk', name: 'Українська', og: 'uk_UA' },
  { code: 'ar', hl: 'ar', name: 'العربية', og: 'ar_AR', dir: 'rtl' },
  { code: 'hi', hl: 'hi', name: 'हिन्दी', og: 'hi_IN' },
  { code: 'id', hl: 'id', name: 'Bahasa Indonesia', og: 'id_ID' },
  { code: 'zh', hl: 'zh-Hans', name: '简体中文', og: 'zh_CN' },
  { code: 'ja', hl: 'ja', name: '日本語', og: 'ja_JP' },
  { code: 'ko', hl: 'ko', name: '한국어', og: 'ko_KR' }
];
const readJson = (f) => JSON.parse(fs.readFileSync(path.join(SRC, 'i18n', f), 'utf8'));
const DICT = {};
for (const L of ALL_LANGS) {
  if (fs.existsSync(path.join(SRC, 'i18n', `${L.code}.json`))) DICT[L.code] = readJson(`${L.code}.json`);
}
const LANGS = ALL_LANGS.filter((L) => DICT[L.code]);
const LANG = Object.fromEntries(LANGS.map((L) => [L.code, L]));
const STRUCT = readJson('_projects.json');

const t = (lang, k) => (DICT[lang].T[k] !== undefined ? DICT[lang].T[k] : DICT.en.T[k]);
const T = (lang) => Object.assign({}, DICT.en.T, DICT[lang].T);
const project = (i, lang) => Object.assign({}, STRUCT[i], DICT.en.P[i], (DICT[lang].P || [])[i] || {});
const projects = (lang) => STRUCT.map((_, i) => project(i, lang));

/* ------------------------------------------------------------------ paths */
const homePath = (l) => (l === 'en' ? '/' : `/${l}`);
const listPath = (l) => (l === 'en' ? '/projects' : l === 'tr' ? '/tr/projeler' : `/${l}/projects`);
const projectPath = (p, l) => (l === 'en' ? `/projects/${p.slug}` : l === 'tr' ? `/tr/projeler/${p.slugTr}` : `/${l}/projects/${p.slug}`);
const privacyPath = (l) => (l === 'tr' ? '/privacy?lang=tr' : '/privacy');
const fileFor = (url) => (url === '/' ? 'index.html' : url.slice(1) + '.html');
const appStoreUrl = (l) => (l === 'tr' ? `https://apps.apple.com/tr/app/id${APP_ID}` : `https://apps.apple.com/app/id${APP_ID}`);

/* ------------------------------------------------------------------ helpers */
fs.rmSync(OUT, { recursive: true, force: true });
fs.cpSync(SRC, OUT, { recursive: true, filter: (src) => !src.includes(`${path.sep}i18n`) });

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const safeJson = (obj) => JSON.stringify(obj).replace(/</g, '\\u003c').replace(/[\u2028\u2029]/g, (c) => (c === '\u2028' ? '\\u2028' : '\\u2029'));
const write = (rel, text) => { const f = path.join(OUT, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, text); };
const exists = (rel) => fs.existsSync(path.join(OUT, rel));
// Give each HTML response a fresh CSP nonce without invoking Functions for static assets.
const routes = JSON.parse(fs.readFileSync(path.join(SRC, '_routes.json'), 'utf8'));
const publicRoutes = LANGS.flatMap(({code}) => [homePath(code), listPath(code), listPath(code) + '/*']);
routes.include = [...new Set([...routes.include, '/admin', '/privacy', '/404', ...publicRoutes])];
write('_routes.json', JSON.stringify(routes, null, 2));
const fill = (s, vars) => String(s).replace(/\{(\w+)\}/g, (m, k) => (vars[k] !== undefined ? vars[k] : m));

function lastmod(...files) {
  try {
    const d = execSync(`git log -1 --format=%cs -- ${files.map((f) => JSON.stringify(f)).join(' ')}`, { cwd: ROOT, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(d)) return d;
  } catch (e) { /* not a git checkout */ }
  return TODAY;
}

/* --------------------------------------------------------- minify + cache busting */
// Light, safe minification: comments and indentation go, code stays as written.
function minifyCss(css) {
  return css.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\s*\n\s*/g, '\n').replace(/\n+/g, '\n').replace(/\s*([{};,])\s*/g, '$1').replace(/;}/g, '}').trim();
}
function minifyJs(js) {
  // Only whole-line comments and leading indentation are removed, so no code is ever rewritten.
  return js.split('\n').map((line) => line.replace(/^\s+/, ''))
    .filter((line) => line !== '' && !/^\/\/(?![#@])/.test(line) && !/^\/\*[^]*\*\/$/.test(line))
    .join('\n') + '\n';
}
// The hero canvas and flight path depend on motion.css for their layout.
// Ship home styles together so they arrive in order, without a partially styled hero.
const projectStyles = ['styles.css', 'ankara.css'];
const homeStyles = [...projectStyles, 'motion.css', 'studio.css', 'evening.css'];
const fontManifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'scripts/home-fonts.json'), 'utf8'));
// Keep the original face descriptors, including stretch and variable weights.
// Disjoint ranges avoid downloading the full face for the same characters.
function splitFont(face) {
  const name = face.match(/\/fonts\/([\w-]+\.woff2)/)?.[1];
  const split = fontManifest[name];
  if (!split) return face;
  const withRange = range => face.replace(/unicode-range:[^;]+;/, `unicode-range: ${range};`);
  return withRange(split.primary).replace(name, split.file) + '\n' + withRange(split.fallback);
}
for (const [bundle, files] of [['home.css', homeStyles], ['projects.css', projectStyles]]) {
  const css = files.map(file => fs.readFileSync(path.join(OUT, file), 'utf8')).join('\n');
  write(bundle, css.replace(/@font-face\s*\{[^}]*\}/g, splitFont));
}
const hashes = {};
for (const f of fs.readdirSync(OUT)) {
  if (!/\.(js|css)$/.test(f)) continue;
  const full = path.join(OUT, f);
  let text = fs.readFileSync(full, 'utf8');
  text = f.endsWith('.css') ? minifyCss(text) : minifyJs(text);
  fs.writeFileSync(full, text);
  hashes[f] = crypto.createHash('sha256').update(text).digest('hex').slice(0, 10);
}
const stamp = (html) => html.replace(/(["'])\/([a-z0-9]+\.(?:js|css))\?v=[^"']*\1/g, (m, q, f) => (hashes[f] ? `${q}/${f}?v=${hashes[f]}${q}` : m));

// Only anonymous portfolio pages get Early Hints. Reuse their exact release URLs
// so the preload and the render-blocking request share a single download.
const preload = files => files.map(file =>
  `</${file}?v=${hashes[file]}>; rel=preload; as=${file.endsWith('.css') ? 'style' : 'script'}`
).join(', ');
const sharedHints = preload(['projects.css']);
const homeHints = preload(['home.css']);
// Discover the correct theme image during HTML parsing, without waiting on
// a synchronous request. Only this exact build of boot.js can run inline.
const boot = fs.readFileSync(path.join(OUT, 'boot.js'), 'utf8').replace(/\r\n?/g, '\n');
if (/<\/script/i.test(boot)) throw new Error('Unsafe closing tag in boot.js');
const bootHash = crypto.createHash('sha256').update(boot).digest('base64');
const headersFile = path.join(OUT, '_headers');
const policy = fs.readFileSync(headersFile, 'utf8');
if (!policy.includes("script-src 'self'")) throw new Error('Missing script policy');
fs.writeFileSync(headersFile, policy.replace("script-src 'self'", `script-src 'self' 'sha256-${bootHash}'`));
const homeRoutes = new Set(LANGS.map(({ code }) => homePath(code)));
const headerRules = publicRoutes.map(route =>
  `${route}\n  Cache-Control: public, max-age=0, must-revalidate\n  Link: ${homeRoutes.has(route) ? homeHints : sharedHints}\n`
);
fs.appendFileSync(path.join(OUT, '_headers'), '\n' + headerRules.join('\n'));

/* --------------------------------------------------------- shared bits */
const SAME_AS = ['https://www.linkedin.com/in/bcvk', 'https://github.com/bcvk', 'https://claude.ai/u/bu', 'https://minikkalp.app', 'https://littlepip.app', `https://apps.apple.com/app/id${APP_ID}`, 'https://usetamga.com'];
const person = (lang) => ({
  '@type': 'Person', '@id': ME, name: 'Burak Çevik', alternateName: ['Burak Cevik', 'bcvk'],
  disambiguatingDescription: 'Customer support operations lead and Assistant Project Manager at ModSquad, based in Ankara, Türkiye. Maker of the iOS app Minik Kalp and of Tamga. Not the Turkish film director of the same name.',
  description: t(lang, 'meta.person'),
  givenName: 'Burak', familyName: 'Çevik', url: `${SITE}/`, email: 'mailto:hello@burak.pm',
  image: { '@type': 'ImageObject', url: `${SITE}/assets/burak.jpg`, width: 491, height: 617, caption: 'Burak Çevik' },
  jobTitle: 'Assistant Project Manager', worksFor: { '@type': 'Organization', name: 'ModSquad', url: 'https://modsquad.com' },
  address: { '@type': 'PostalAddress', addressLocality: 'Ankara', addressCountry: 'TR' },
  nationality: { '@type': 'Country', name: 'Türkiye' },
  knowsLanguage: ['tr', 'en'],
  knowsAbout: ['Customer experience', 'Customer support operations', 'Multilingual customer support', 'Team leadership', 'KPI management', 'Quality assurance', 'Coaching', 'Workforce scheduling', 'Google Apps Script', 'n8n', 'Claude API', 'Process automation', 'iOS apps', 'International trade', 'Logistics'],
  hasOccupation: { '@type': 'Occupation', name: 'Assistant Project Manager', occupationLocation: { '@type': 'Country', name: 'Türkiye' }, skills: 'Multilingual support operations, KPI management, quality frameworks, coaching, automation' },
  sameAs: SAME_AS
});
const website = () => ({
  '@type': 'WebSite', '@id': `${SITE}/#site`, url: `${SITE}/`, name: 'Burak Çevik', alternateName: ['burak.pm', 'Burak Cevik'],
  inLanguage: LANGS.map((L) => L.hl), publisher: { '@id': ME },
  description: 'Personal site of Burak Çevik: multilingual customer support operations, team leadership, automation and the apps he builds.'
});

const ogImage = (p, lang) => {
  const own = `/assets/og/${p.id}-${lang === 'tr' ? 'tr' : 'en'}.png`;
  return exists(own) ? SITE + own : `${SITE}/assets/${lang === 'tr' ? 'og-tr' : 'og'}.png`;
};
const homeOg = (lang) => `${SITE}/assets/${lang === 'tr' ? 'og-tr' : 'og'}.png`;

function alternatesFor(pathOf) {
  return LANGS.map((L) => `<link rel="alternate" hreflang="${L.hl}" href="${SITE}${pathOf(L.code)}">`).join('\n') +
    `\n<link rel="alternate" hreflang="x-default" href="${SITE}${pathOf('en')}">`;
}

function headTags({ lang, title, description, canonical, pathOf, image, type = 'website', ld, extra = '', leadImage }) {
  const L = LANG[lang];
  return `<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<meta name="author" content="Burak Çevik">
<meta name="robots" content="index, follow, max-image-preview:large">
<link rel="canonical" href="${SITE}${canonical}">
${alternatesFor(pathOf)}
${leadImage ? `<link rel="preload" as="image" ${leadImage} fetchpriority="high">` : ''}
<script${type === 'profile' ? ' data-home' : ''}>${boot}</script>
<meta name="theme-color" content="#ffebcc" media="(prefers-color-scheme: light)">
<meta name="theme-color" content="#101f34" media="(prefers-color-scheme: dark)">
<meta property="og:type" content="${type}">
<meta property="og:site_name" content="Burak Çevik">
<meta property="og:url" content="${SITE}${canonical}">
<meta property="og:locale" content="${L.og}">
${LANGS.filter((x) => x.code !== lang).map((x) => `<meta property="og:locale:alternate" content="${x.og}">`).join('\n')}
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:image" content="${image}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">${extra}
<link rel="icon" href="/assets/horizon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/assets/apple-touch-icon.png">
<link rel="manifest" href="/site.webmanifest">
<link rel="stylesheet" href="/${type === 'profile' ? 'home' : 'projects'}.css?v=1">
<script type="application/ld+json">${safeJson({ '@context': 'https://schema.org', '@graph': ld })}</script>`;
}
const htmlOpen = (lang) => `<!doctype html>
<html lang="${LANG[lang].hl}"${LANG[lang].dir ? ` dir="${LANG[lang].dir}"` : ''} data-lang="${lang}" data-theme="light" data-lang-fixed>`;

const ICON_SUN = '<svg class="i-sun" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v2.4M12 19.1v2.4M2.5 12h2.4M19.1 12h2.4M5.3 5.3l1.7 1.7M17 17l1.7 1.7M5.3 18.7 7 17M17 7l1.7-1.7"/></svg>';
const ICON_MOON = '<svg class="i-moon" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 14.6A8.2 8.2 0 0 1 9.4 4a8.2 8.2 0 1 0 10.6 10.6Z"/></svg>';
const ICON_GLOBE = '<svg class="i-globe" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.6"/><path d="M3.6 12h16.8M12 3.4c2.4 2.4 3.6 5.3 3.6 8.6s-1.2 6.2-3.6 8.6c-2.4-2.4-3.6-5.3-3.6-8.6S9.6 5.8 12 3.4Z"/></svg>';

// The language menu works without JavaScript: a details element with one link per language.
// Each language shows its own name, its name in the page's language and its code. common.js
// adds a "suggested for you" row from the visitor's country or browser.
const ICON_CHECK = '<svg class="langs__check" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
function langMenu(lang, pathOf) {
  return `<details class="langs" data-langs>
      <summary class="tool" aria-label="${esc(t(lang, 'aria.lang'))}" title="${esc(t(lang, 'lang.title'))}">${ICON_GLOBE}<span>${lang.toUpperCase()}</span></summary>
      <div class="langs__panel">
        <ul class="langs__list">${LANGS.map((L) => `
          <li><a href="${pathOf(L.code)}" hreflang="${L.hl}" data-lang-link="${L.code}"${L.code === lang ? ' aria-current="true"' : ''}><bdi lang="${L.hl}">${esc(L.name)}</bdi>${L.code === lang ? ICON_CHECK : ''}</a></li>`).join('')}
        </ul>
      </div>
    </details>`;
}

function topbar(lang, pathOf) {
  return `<header class="topbar">
  <a class="brand" href="${homePath(lang)}" aria-label="${esc(t(lang, 'aria.home'))}"><span class="brand__mark" aria-hidden="true">b</span><span class="brand__name">burak<b>.pm</b></span></a>
  <nav class="nav" aria-label="${esc(t(lang, 'aria.pages'))}">
    <a href="${listPath(lang)}">${esc(t(lang, 'nav.projects'))}</a>
    <a href="${homePath(lang)}#now">${esc(t(lang, 'nav.now'))}</a>
    <a href="${homePath(lang)}#contact">${esc(t(lang, 'nav.contact'))}</a>
  </nav>
  <div class="tools">
    ${langMenu(lang, pathOf)}
    <button class="tool" type="button" data-action="theme" aria-label="${esc(t(lang, 'aria.theme'))}">${ICON_SUN}${ICON_MOON}</button>
  </div>
</header>`;
}

function footer(lang) {
  return `<footer class="footer">
  <p>${esc(t(lang, 'footer.made'))}</p>
  <p class="footer__links"><a href="${homePath(lang)}">burak.pm</a><a href="${privacyPath(lang)}">${esc(t(lang, 'footer.privacy'))}</a></p>
</footer>
<script src="/common.js?v=1" defer></script>
<script src="/page.js?v=1" defer></script>
</body>
</html>
`;
}

// Static App Store card for Minik Kalp; common.js fills in the live rating and version.
// Ratings come from the Turkish storefront, where the app has its reviews.
function appCard(lang, h = 'h3') {
  return `<aside class="appcard" data-appcard data-country="tr" aria-labelledby="appcard-title-${lang}">
      <span class="appcard__icon" aria-hidden="true"><img data-app-icon src="/assets/art/minik-icon.webp" alt="" width="72" height="72" loading="lazy" decoding="async"></span>
      <div class="appcard__body">
        <p class="appcard__kicker">${esc(t(lang, 'app.kicker'))}</p>
        <${h} class="appcard__title" id="appcard-title-${lang}">Minik Kalp</${h}>
        <p class="appcard__meta"><span class="appcard__stars" data-app-stars hidden aria-hidden="true"><i></i></span><span data-app-rating>${esc(t(lang, 'app.new'))}</span><span>${esc(t(lang, 'app.platforms'))}</span><span>${esc(fill(t(lang, 'app.countries'), { n: APP_COUNTRIES }))}</span></p>
        <p class="appcard__meta appcard__meta--small"><span data-app-version hidden></span><span>${esc(t(lang, 'app.free'))}</span></p>
      </div>
      <a class="btn btn--solid appcard__get" href="${appStoreUrl(lang)}" target="_blank" rel="noopener" data-ev="appstore"><svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M16.4 12.6c0-2.3 1.9-3.4 2-3.5-1.1-1.6-2.8-1.8-3.4-1.8-1.4-.2-2.8.8-3.5.8s-1.9-.8-3.1-.8c-1.6 0-3 .9-3.8 2.3-1.6 2.8-.4 7 1.2 9.3.8 1.1 1.7 2.4 2.9 2.3 1.2 0 1.6-.7 3-.7s1.8.7 3 .7c1.3 0 2.1-1.1 2.8-2.3.9-1.3 1.3-2.6 1.3-2.6s-2.4-1-2.4-3.7ZM14.2 5.8c.6-.8 1.1-1.9 1-3-.9 0-2.1.6-2.7 1.4-.6.7-1.1 1.8-1 2.9 1 .1 2.1-.5 2.7-1.3Z"/></svg><span>${esc(t(lang, 'app.get'))}</span></a>
    </aside>`;
}

// Everything the page script needs: the copy in this language (English filled in for gaps),
// project data with their URLs, and the language list. JSON is inert, so the CSP is happy.
function pageData(lang) {
  return `<script type="application/json" id="bp-data">${safeJson({
    lang, hl: LANG[lang].hl, dir: LANG[lang].dir || 'ltr', home: homePath(lang), list: listPath(lang),
    T: T(lang), P: projects(lang).map((p) => ({ ...p, url: projectPath(p, lang) })),
    langs: LANGS.map((L) => ({ code: L.code, name: L.name, home: homePath(L.code) }))
  })}</script>`;
}

// Project pages only need the live App Store labels, not the home simulator and project data.
function appLabels(lang) {
  const keys = ['app.rating', 'app.ratings', 'app.version', 'app.updated'];
  return `<script type="application/json" id="bp-data">${safeJson({ T: Object.fromEntries(keys.map(k => [k, t(lang, k)])) })}</script>`;
}

const artSize = { dash: [1053, 540], chip: [623, 540], 'minik-screens': [769, 532], tamga: [1200, 437] };
const imageFor = p => `/assets/art/${p.art || p.id}.webp`;
const posterFor = p => `/assets/art/${p.id}-poster.jpg`;
// Share the exact same candidates between preload and picture. Grid images
// are contained within a 150px tall slot, so their painted width is capped.
function projectSource(p, gridItem, preload = false) {
  if (p.video) return preload ? `href="${gridItem ? imageFor(p) : posterFor(p)}"` : '';
  const name = p.art || p.id;
  const [w, h] = artSize[name];
  const base = '/assets/art/' + name;
  const sizes = gridItem ? `${Math.ceil(150 * w / h)}px` : '(max-width: 900px) calc(87vw - 110px), min(40vw, 500px)';
  const prefix = preload ? 'image' : '';
  return `type="image/avif" ${prefix}srcset="${base}-600.avif 600w, ${base}-${w}.avif ${w}w" ${prefix}sizes="${sizes}"`;
}
function projectImage(p, alt, lead, gridItem = false) {
  const [w, h] = artSize[p.art || p.id];
  const priority = lead ? 'loading="eager" fetchpriority="high"' : 'loading="lazy" fetchpriority="low"';
  const img = `<img src="${imageFor(p)}" alt="${esc(alt)}" width="${w}" height="${h}" ${priority} decoding="async">`;
  const source = projectSource(p, gridItem);
  return source ? `<picture><source ${source}>${img}</picture>` : img;
}
const media = p => p.video
  ? `<video width="1200" height="514" muted loop playsinline preload="none" poster="${posterFor(p)}" aria-label="${esc(p.title)}"><source src="/assets/art/${p.id}.webm" type="video/webm"><source src="/assets/art/${p.id}.mp4" type="video/mp4"></video>`
  : projectImage(p, `${p.title}: ${p.blurb}`, true);

function grid(list, lang, isIndex = false) {
  return `<ul class="pgrid">${list.map((p, i) => `
  <li><a href="${projectPath(p, lang)}">${projectImage(p, p.title, isIndex && i === 0, true)}<span><b>${esc(p.title)}</b><span>${esc(p.blurb)}</span></span></a></li>`).join('')}
</ul>`;
}

/* --------------------------------------------------------- project pages */
function projectPage(i, lang) {
  const p = project(i, lang);
  const url = projectPath(p, lang);
  const pathOf = (l) => projectPath(project(i, l), l);
  const title = `${p.title} | Burak Çevik`;
  const crumbsName = t(lang, 'nav.projects');
  const ld = [
    person(lang),
    {
      '@type': p.app ? 'SoftwareApplication' : 'CreativeWork',
      '@id': `${SITE}${url}#work`, name: p.title, headline: p.title, description: p.blurb,
      abstract: p.lede, url: `${SITE}${url}`, inLanguage: LANG[lang].hl, image: ogImage(p, lang),
      keywords: p.tags.join(', '), author: { '@id': ME }, creator: { '@id': ME },
      isPartOf: { '@id': `${SITE}/#site` },
      ...(p.app ? { applicationCategory: p.app.category, operatingSystem: p.app.os, sameAs: p.id === 'minik' ? [p.link, `https://apps.apple.com/app/id${APP_ID}`] : p.link } : {})
    },
    { '@type': 'BreadcrumbList', itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Burak Çevik', item: `${SITE}${homePath(lang)}` },
      { '@type': 'ListItem', position: 2, name: crumbsName, item: `${SITE}${listPath(lang)}` },
      { '@type': 'ListItem', position: 3, name: p.title, item: `${SITE}${url}` }
    ] }
  ];
  const others = projects(lang).filter((x) => x.id !== p.id);
  return `${htmlOpen(lang)}
<head>
${headTags({ lang, title, description: p.blurb, canonical: url, pathOf, image: ogImage(p, lang), type: 'article', ld, leadImage: projectSource(p, false, true) })}
</head>
<body class="pp-page">
<a class="skip" href="#main">${esc(t(lang, 'skip'))}</a>
${topbar(lang, pathOf)}
<nav class="crumbs" aria-label="${esc(t(lang, 'aria.crumbs'))}"><ol>
  <li><a href="${homePath(lang)}">Burak Çevik</a></li>
  <li><a href="${listPath(lang)}">${esc(crumbsName)}</a></li>
  <li aria-current="page">${esc(p.title)}</li>
</ol></nav>
<main id="main">
  <article class="pp${p.tone ? ' pp--' + p.tone : ''}">
    <div class="pp__text">
      ${p.noai ? `<p class="pp__kicker"><span class="noai">${esc(t(lang, 'card.noai'))}</span></p>` : ''}
      <h1>${esc(p.title)}</h1>
      <p class="pp__lede">${esc(p.lede)}</p>
      <div class="pp__case">
        <h2>${esc(t(lang, 'sheet.problem'))}</h2>
        <p>${esc(p.problem)}</p>
        <h2>${esc(t(lang, 'sheet.built'))}</h2>
        <ul class="sheet__points">${p.points.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
        <h2>${esc(t(lang, 'sheet.result'))}</h2>
        <p>${esc(p.result)}</p>
      </div>
      <ul class="tags pp__tags">${p.tags.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
      ${p.id === 'minik' ? appCard(lang) + appLabels(lang) : ''}
      <div class="pp__foot">
        ${p.id === 'dash' ? `<a class="btn btn--ghost" href="${homePath(lang)}#demo">${esc(t(lang, 'board.title'))}</a>` : ''}
        ${p.link ? `<a class="btn btn--solid" href="${esc(p.link)}" target="_blank" rel="noopener">${esc(t(lang, 'card.visit'))}</a>` : ''}
        <a class="btn ${p.link ? 'btn--ghost' : 'btn--solid'}" href="${homePath(lang)}#contact">${esc(t(lang, 'hero.cta2'))}</a>
        <a class="btn btn--ghost" href="${listPath(lang)}">${esc(t(lang, 'projects.all'))}</a>
      </div>
    </div>
    <figure class="pp__art" aria-hidden="${p.video ? 'false' : 'true'}">${media(p)}</figure>
  </article>
  <section class="pp-more" aria-labelledby="more-title">
    <h2 id="more-title">${esc(t(lang, 'meta.more'))}</h2>
    ${grid(others, lang)}
  </section>
</main>
${footer(lang)}`;
}

function listPage(lang) {
  const url = listPath(lang);
  const title = t(lang, 'meta.listTitle');
  const description = t(lang, 'meta.listDescription');
  const list = projects(lang);
  const ld = [
    person(lang),
    { '@type': 'CollectionPage', '@id': `${SITE}${url}#page`, url: `${SITE}${url}`, name: title, description, inLanguage: LANG[lang].hl, about: { '@id': ME },
      mainEntity: { '@type': 'ItemList', itemListElement: list.map((p, n) => ({ '@type': 'ListItem', position: n + 1, url: `${SITE}${projectPath(p, lang)}`, name: p.title })) } },
    { '@type': 'BreadcrumbList', itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Burak Çevik', item: `${SITE}${homePath(lang)}` },
      { '@type': 'ListItem', position: 2, name: t(lang, 'nav.projects'), item: `${SITE}${url}` }
    ] }
  ];
  return `${htmlOpen(lang)}
<head>
${headTags({ lang, title, description, canonical: url, pathOf: listPath, image: homeOg(lang), ld, leadImage: projectSource(list[0], true, true) })}
</head>
<body class="pi-page">
<a class="skip" href="#main">${esc(t(lang, 'skip'))}</a>
${topbar(lang, listPath)}
<nav class="crumbs" aria-label="${esc(t(lang, 'aria.crumbs'))}"><ol>
  <li><a href="${homePath(lang)}">Burak Çevik</a></li>
  <li aria-current="page">${esc(t(lang, 'nav.projects'))}</li>
</ol></nav>
<main id="main" class="pi">
  <h1>${esc(t(lang, 'projects.title'))}</h1>
  <p>${esc(t(lang, 'projects.lede'))}</p>
  ${grid(list, lang, true)}
  ${appCard(lang, 'h2')}
  ${appLabels(lang)}
</main>
${footer(lang)}`;
}

/* --------------------------------------------------------- home pages */
function cardArt(p) {
  if (p.video) return `<img src="/assets/art/${p.id}-poster-card.webp" width="640" height="274" alt="" loading="lazy" decoding="async">`;
  const name = p.art || p.id;
  const dims = artSize[name];
  const base = '/assets/art/' + name;
  if (!dims) return `<img src="${base}.webp" alt="" loading="lazy" decoding="async">`;
  const [w,h] = dims;
  return `<picture><source type="image/avif" srcset="${base}-600.avif 600w, ${base}-${w}.avif ${w}w" sizes="(max-width: 760px) calc(100vw - 84px), (max-width: 1450px) 44vw, 630px">
    <img src="${base}.webp" width="${w}" height="${h}" alt="" loading="lazy" fetchpriority="low" decoding="async"></picture>`;
}
function cards(lang) {
  return projects(lang).map((p, i) => `<a class="card card--${p.size}${p.tone ? ' card--' + p.tone : ''}" href="${projectPath(p, lang)}" data-cats="${p.cats.join(' ')}" data-ev="project-${p.id}" style="--d:${i}">
        <span class="card__spot"></span>
        <span class="card__art" aria-hidden="true">${cardArt(p)}</span>
        <span class="card__text"><h3>${esc(p.title)}</h3><p>${esc(p.blurb)}</p>
        <span class="card__foot"><span class="card__more">${esc(t(lang, 'card.more'))}</span>${p.noai ? `<span class="noai">${esc(t(lang, 'card.noai'))}</span>` : ''}</span></span></a>${p.id === 'minik' ? '\n      ' + appCard(lang) : ''}`).join('\n      ');
}

function sub(html, from, to) {
  if (!html.includes(from)) throw new Error('build: marker not found ' + from);
  return html.replace(from, to);
}

const TEMPLATE = fs.readFileSync(path.join(SRC, 'index.html'), 'utf8').replace(/\r\n/g, '\n');
function homePage(lang) {
  const url = homePath(lang);
  const ld = [
    person(lang),
    website(),
    { '@type': 'ProfilePage', '@id': `${SITE}${url === '/' ? '/' : url}#page`, url: `${SITE}${url}`, name: 'Burak Çevik', isPartOf: { '@id': `${SITE}/#site` },
      mainEntity: { '@id': ME }, dateModified: TODAY, inLanguage: LANG[lang].hl },
    { '@type': 'FAQPage', '@id': `${SITE}${url === '/' ? '/' : url}#faq`, inLanguage: LANG[lang].hl, mainEntity: [1, 2, 3].map((n) => ({
      '@type': 'Question', name: t(lang, `faq.q${n}`), acceptedAnswer: { '@type': 'Answer', text: t(lang, `faq.a${n}`) } })) }
  ];
  const extra = `\n<meta property="profile:first_name" content="Burak">\n<meta property="profile:last_name" content="Çevik">`;
  let html = TEMPLATE;
  html = html.replace(/^<!doctype html>\n<html[^>]*>/, htmlOpen(lang));
  html = html.replace(/<head>[\s\S]*?<\/head>/, `<head>\n${headTags({ lang, title: t(lang, 'title'), description: t(lang, 'meta.description'), canonical: url, pathOf: homePath, image: homeOg(lang), type: 'profile', ld, extra })}\n</head>`);
  // Every plain text element marked with data-i18n gets its copy in this language.
  html = html.replace(/<([a-z0-9]+)(\s[^>]*?\bdata-i18n="([^"]+)"[^>]*)>([^<]*)<\/\1>/g, (m, tag, attrs, key) => {
    const v = t(lang, key);
    return typeof v === 'string' ? `<${tag}${attrs}>${esc(v)}</${tag}>` : m;
  });
  html = html.replace(/(\saria-label=")[^"]*("[^>]*?\sdata-i18n-aria="([^"]+)")/g, (m, a, b, key) => `${a}${esc(t(lang, key))}${b}`);
  html = html.replace(/(\stitle=")[^"]*("[^>]*?\sdata-i18n-title="([^"]+)")/g, (m, a, b, key) => `${a}${esc(t(lang, key))}${b}`);
  html = sub(html, '<!--langs-->', langMenu(lang, homePath));
  html = sub(html, '\n    <!--appcard-->', ''); // the card sits right under Minik Kalp in the bento
  html = sub(html, '<!--data-->', pageData(lang));
  html = html.replace('<!--ld-->\n', '');
  html = html.replace(/href="\/privacy"/g, `href="${privacyPath(lang)}"`);
  html = html.replace('<div class="bento" data-projects></div>', `<div class="bento" data-projects>\n      ${cards(lang)}\n    </div>`);
  const steps = t(lang, 'path.steps');
  html = html.replace('<p class="path__when" data-path-when></p>', `<p class="path__when" data-path-when>${esc(steps[2][0])}</p>`);
  html = html.replace('<p class="path__text" data-path-text></p>', `<p class="path__text" data-path-text>${esc(steps[2][1])}</p>`);
  return html;
}

/* --------------------------------------------------------- write pages */
for (const L of LANGS) {
  write(fileFor(homePath(L.code)), stamp(homePage(L.code)));
  write(fileFor(listPath(L.code)), stamp(listPage(L.code)));
  STRUCT.forEach((_, i) => write(fileFor(projectPath(project(i, L.code), L.code)), stamp(projectPage(i, L.code))));
}
for (const f of ['privacy.html', '404.html', 'admin.html']) write(f, stamp(fs.readFileSync(path.join(SRC, f), 'utf8')));

/* --------------------------------------------------------- sitemap */
const homeDate = lastmod('site/index.html', 'site/i18n', 'site/app.js', 'scripts/build.mjs');
const contentDate = lastmod('site/i18n', 'scripts/build.mjs');
const groups = [
  { pathOf: homePath, date: homeDate, priority: 1.0 },
  { pathOf: listPath, date: contentDate, priority: 0.8 },
  ...STRUCT.map((_, i) => ({ pathOf: (l) => projectPath(project(i, l), l), date: contentDate, priority: 0.7 }))
];
const altLinks = (g) => LANGS.map((L) => `\n    <xhtml:link rel="alternate" hreflang="${L.hl}" href="${SITE}${g.pathOf(L.code)}"/>`).join('') +
  `\n    <xhtml:link rel="alternate" hreflang="x-default" href="${SITE}${g.pathOf('en')}"/>`;
const urls = groups.flatMap((g) => LANGS.map((L) => `  <url>
    <loc>${SITE}${g.pathOf(L.code)}</loc>
    <lastmod>${g.date}</lastmod>
    <priority>${(L.code === 'en' ? g.priority : L.code === 'tr' ? g.priority - 0.1 : g.priority - 0.2).toFixed(1)}</priority>${altLinks(g)}
  </url>`));
urls.push(`  <url>
    <loc>${SITE}/privacy</loc>
    <lastmod>${lastmod('site/privacy.html')}</lastmod>
    <priority>0.3</priority>
  </url>`);
write('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${urls.join('\n')}
</urlset>
`);

/* --------------------------------------------------------- llms.txt */
const en = (k) => t('en', k);
const llmsIntro = `# Burak Çevik

> Burak Çevik (also written Burak Cevik) is a customer support operations lead based in Ankara, Türkiye. He is an Assistant Project Manager at ModSquad, where he leads a multilingual support team, and he builds the automations that take repetitive work off his team. He makes the iOS app Minik Kalp (live in ${APP_COUNTRIES} countries) and Tamga, an AI product for exporters. He is not the Turkish film director of the same name.

Last updated: ${TODAY}`;

const llmsAbout = `## About

- Role: Assistant Project Manager, Customer Support and QA, at ModSquad (customer experience outsourcing), since January 2025. Before that Customer Support Team Lead (Nov 2022 – Jan 2025) and Customer Support Specialist (Aug 2021 – Nov 2022) at ModSquad, and sales and retention at Türk Telekom's call center (2020 – 2021).
- Work: leads a multilingual support team across chat, email and phone for a major consumer subscription app; owns KPIs and SLAs, quality reviews and calibration, coaching and onboarding; finds the root causes of repeat contacts and turns them into playbooks, macros and automation.
- Builds: reporting and automations with Google Apps Script, n8n, SQL, Tableau and the Claude API.
- Data rule: team and customer data never goes into AI tools.
- Tools: Zendesk, Freshdesk, Salesforce, HubSpot, Jira, Confluence, Tableau, Google Workspace.
- Languages: Turkish (native), English (C2). Learning Spanish.
- Studies: international trade and logistics.
- Location: Ankara, Türkiye. Works remotely.`;

const llmsLinks = `## Profiles and contact

- Website: ${SITE}/
- LinkedIn: https://www.linkedin.com/in/bcvk
- GitHub: https://github.com/bcvk
- Claude Explore: https://claude.ai/u/bu
- Minik Kalp: https://minikkalp.app (App Store: https://apps.apple.com/app/id${APP_ID})
- Tamga: https://usetamga.com
- Email: hello@burak.pm
- Book a call: 30 minute intro over Google Meet, from the contact section of the home page`;

const llmsFaq = `## FAQ

${[1, 2, 3].map((n) => `### ${en(`faq.q${n}`)}\n\n${en(`faq.a${n}`)}`).join('\n\n')}`;

write('llms.txt', `${llmsIntro}

${llmsAbout}

## Pages

- [Home](${SITE}/): who he is, what he does, his path and current focus
- [Projects](${SITE}/projects): everything he has built, with a page per project
- [Privacy](${SITE}/privacy): what the site collects and how long it keeps it
- [Full text for language models](${SITE}/llms-full.txt): every page's text in one file
- The site is also available in ${LANGS.length - 1} other languages: ${LANGS.filter((L) => L.code !== 'en').map((L) => `[${L.name}](${SITE}${homePath(L.code)})`).join(', ')}

## Projects

${projects('en').map((p) => `- [${p.title}](${SITE}${projectPath(p, 'en')}): ${p.blurb}`).join('\n')}

${llmsLinks}

${llmsFaq}
`);

write('llms-full.txt', `${llmsIntro}

${llmsAbout}

## What he does

### ${en('work.a.title')}
${en('work.a.body')}

### ${en('work.b.title')}
${en('work.b.body')}

### ${en('work.c.title')}
${en('work.c.body')}

## Path

${en('path.steps').map(([h, x], i) => `- ${[en('path.s1.role'), en('path.s2.role'), en('path.s3.role'), en('path.s4.role')][i]} (${h}): ${x}`).join('\n')}

## Projects

${projects('en').map((p) => `### ${p.title}

${p.blurb}

${p.lede}

- The problem: ${p.problem}
- What was built: ${p.points.join('; ')}
- The result: ${p.result}
- Tags: ${p.tags.join(', ')}
- Page: ${SITE}${projectPath(p, 'en')}${p.link ? `\n- Link: ${p.link}` : ''}`).join('\n\n')}

## These days

${[1, 2, 3, 4].map((n) => `- ${en(`now.${n}.t`)}: ${en(`now.${n}.d`)}`).join('\n')}

${llmsLinks}

${llmsFaq}
`);

/* --------------------------------------------------------- App Store snapshot */
// A fallback for the App Store card, refreshed on every deploy. Visitors normally get live data.
{
  const snap = {};
  for (const c of ['tr', 'us']) {
    try {
      const r = await fetch(`https://itunes.apple.com/lookup?id=${APP_ID}&entity=software&country=${c}`, { signal: AbortSignal.timeout(8000) });
      const d = r.ok ? await r.json() : null;
      const a = d && d.results && d.results[0];
      if (a) snap[c] = { averageUserRating: a.averageUserRating, userRatingCount: a.userRatingCount, version: a.version, currentVersionReleaseDate: a.currentVersionReleaseDate, artworkUrl512: a.artworkUrl512 };
    } catch (e) { /* offline build: no snapshot */ }
  }
  if (Object.keys(snap).length) write('app-store.json', JSON.stringify(snap));
  console.log(`App Store snapshot: ${Object.keys(snap).join(', ') || 'none'}`);
}

/* --------------------------------------------------------- IndexNow */
// On a production build at Cloudflare, tell Bing, Yandex and others which pages changed.
const INDEXNOW_KEY = '0eb91cc63ddcccc7a89868656a58cafd';
if (process.env.CF_PAGES === '1' && process.env.CF_PAGES_BRANCH === 'main' && exists(`${INDEXNOW_KEY}.txt`)) {
  const urlList = groups.flatMap((g) => LANGS.map((L) => SITE + g.pathOf(L.code))).concat([`${SITE}/llms.txt`]);
  try {
    const r = await fetch('https://api.indexnow.org/indexnow', {
      method: 'POST', headers: { 'Content-Type': 'application/json; charset=utf-8' },
      body: JSON.stringify({ host: 'burak.pm', key: INDEXNOW_KEY, keyLocation: `${SITE}/${INDEXNOW_KEY}.txt`, urlList })
    });
    console.log(`IndexNow: ${r.status} for ${urlList.length} urls`);
  } catch (e) { console.log('IndexNow skipped:', e.message); }
}

const count = fs.readdirSync(OUT, { recursive: true }).filter((f) => f.endsWith('.html')).length;
console.log(`built ${count} html files in ${LANGS.length} languages into dist/`);
