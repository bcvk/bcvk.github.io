// The languages the site is published in. Anything else is stored as English.
export const LANGS = ['en', 'tr', 'de', 'es', 'fr', 'pt', 'it', 'nl', 'pl', 'ru', 'uk', 'ar', 'hi', 'id', 'zh', 'ja', 'ko'];
export const siteLang = (value) => (LANGS.includes(value) ? value : 'en');
