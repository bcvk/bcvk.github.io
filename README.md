# burak.pm

## Ankara tasarımı

Yerel önizleme için proje klasöründe Node.js ile şu komutları çalıştırın.

```sh
node scripts/build.mjs
node scripts/preview.cjs
```

Türkçe sayfa http://127.0.0.1:5281/tr adresinde açılır. Önizleme sunucusu yalnızca bu cihazdan erişime izin verir. Farklı bir port için `node scripts/preview.cjs 5300` kullanabilirsiniz.

Bu önizleme yalnızca statik dosyaları sunar. İletişim formu posta uygulamasına yönlenir. Ziyaretçi haritası yerel önizlemede 18 Aralık 2026 tarihli ülke toplamlarını gösterir. Canlı sayım ve şarkı önerileri için Cloudflare Functions gerekir.

Gündüz ve gece çizimleri `site/assets/art/ankara-day.webp` ile `site/assets/art/ankara-night.webp` dosyalarındadır. İkisi de bu tasarım için ImageGen ile üretildi. Görsel düzen `site/ankara.css`, dil metinleri `site/i18n` içindedir.

## Etkileşimler

Güneş veya ay tema değiştirir. Girişteki kâğıt uçak sayfa açıldığında, iletişimdeki uçak ise o bölüme ilk geldiğinizde B ve Ç harflerini çizer. Uçağa dokunursanız çizimi tekrarlar. Hızlıca fırlatırsanız son hareketinizin yönünde süzülür, ardından rotanın başına dönüp iki harfi yeniden çizer. Yavaşça bırakırsanız doğrudan rotasına döner. Kartpostal yap düğmesi düzenleyiciyi açar. Ziyaretçi manzarayı değiştirip kendi mesajıyla 1800 × 1080 piksel PNG indirebilir. Çipik kartındaki düğme ise dört desenli bir yazıcı simülasyonu açar. Bu demo mikrofon veya fiziksel yazıcı kullanmaz. Çıkartma 720 × 536 piksel PNG olarak kaydedilir.

Her iki görsel de tarayıcıda oluşturulur. Girilen metinler sunucuya iletilmez. Hareketler `site/motion.css`, gece ve gündüz sahnesi ile kartpostal `site/sky.js`, çıkartma simülasyonu `site/printer.js` içindedir. Yeni animasyonlar cihazın hareket azaltma tercihine uyar.

Destek simülasyonundaki gelen kutusu ve canlı akış aynı kurgusal talepleri paylaşır. Kariyer bölümündeki dört çizim ImageGen ile bu site için hazırlandı ve `site/assets/career.webp` dosyasındadır. Ziyaretçi haritasındaki çizgiler ülkeleri Ankara ile birleştirir ve gerçek zamanlı bağlantı rotalarını göstermez. İletişim formundaki pul konu seçer. Mektup önizlemesi gönderim yapmaz. Bu etkileşimlerin kodu `site/app.js` ve `site/studio.css` dosyalarındadır.

[Burak Çevik](https://burak.pm)'s personal site, live at [burak.pm](https://burak.pm).
Plain HTML, CSS and JavaScript with a tiny build step and Cloudflare Pages Functions.

## Layout

    site/             the static site (copied to dist/ by the build)
      index.html      home page template; the build writes one home page per language
      i18n/           copy: <lang>.json for 17 languages (en is the fallback), _projects.json
      app.js          home page behaviour: live queue, projects, songs, contact, command menu
      common.js       language menu and the live App Store card, on every built page
      admin.html/.js  private admin panel at /admin
      page.js         theme toggle for the generated project pages
      _headers        security and cache headers; _routes.json limits where Functions run
    functions/        Pages Functions (/api/*), shared code in functions/_lib
    migrations/       D1 schema, applied in order
    scripts/build.mjs builds dist/: every page in every language, sitemap.xml, llms.txt, llms-full.txt
    index.html, 404.html  only for the old bcvk.github.io address: they point to burak.pm
    scripts/og.py     link preview images for project pages (run after copy changes)

## Build and deploy

Cloudflare Pages builds every push to main with `node scripts/build.mjs` and serves `dist/`.
Local: `node scripts/build.mjs && npx wrangler pages dev dist` (put test secrets in .dev.vars).

## Secrets (encrypted variables in the Pages project)

    SPOTIFY_CLIENT_SECRET, SPOTIFY_REFRESH_TOKEN (optional once connected from the admin panel)
    TURNSTILE_SECRET, RESEND_API_KEY
    IP_HASH_KEY        keys the visitor codes used for rate limits (never store raw IPs)
    SETTINGS_KEY       seals secrets stored in D1 (the Spotify token from the admin panel)
    ADMIN_SESSION_KEY  signs admin sessions

## Admin panel

https://burak.pm/admin mails a one time sign in link to NOTIFY_EMAIL. From there: messages,
song suggestions (approve adds them to a Spotify playlist), visits, health, IndexNow and
maintenance. Spotify must list https://burak.pm/api/admin/spotify/callback as a redirect URI.

Art in site/assets/art was generated with Higgsfield (GPT Image 2.5, Seedance 2.5).

## Languages

English lives at /, every other language at /<code> (Turkish keeps /tr/projeler for its project
list). To add a language, add site/i18n/<code>.json with the same keys as en.json and add the
language to ALL_LANGS in scripts/build.mjs, LANGS in site/boot.js and functions/_lib/langs.js.
