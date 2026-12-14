<p align="center">
  <img src="https://raw.githubusercontent.com/MazenMohamed20/MazenMohamed20/main/assets/19-repo-akama-app.png" alt="akama-app" width="100%">
</p>

<p align="center">
  <img src="akama-home.png" alt="Akama home screen: prayer times for the day" width="320">
</p>

# Akama (أكمة)

An Arabic prayer-times, Quran and adhkar web app that installs on your phone and keeps working offline.

Akama is a static progressive web app: prayer times and qibla for your location, the full Uthmani mushaf, morning and evening adhkar, a daily wird, a tasbih counter, and **Wasla (وصلة)**, which reads a photo of a page from your own printed mushaf and opens that page in the app. There are no ads and no build step.

Live: <https://akama-app.surge.sh/>

## Features

- **Prayer times** from Aladhan, using the Egyptian General Authority of Survey method (method 5) by default, changeable in settings.
- **Mushaf:** Quran text in Uthmani script from AlQuran Cloud, with surah data from Quran.com.
- **Adhkar** for morning and evening, **wird** and **tasbih**.
- **Wasla (page scan):** Tesseract.js with Arabic language data runs in the browser and matches the recognised words against a bundled Quran index (`data/corpus.js`). Photos never leave the device.
- **Offline:** a service worker caches the interface, fonts and Quran text, so the app works without a connection after the first visit.
- **Place names** from OpenStreetMap Nominatim.

## Architecture

Plain HTML, CSS and ES modules. No bundler, no compile step, no `node_modules` at runtime.

```
index.html            entry page
sw.js                 service worker: shell cache-first, API network-first with offline fallback
manifest.webmanifest  install metadata
css/                  app.css, redesign.css (current visual layer), fonts.css
js/                   app.js (routing), store.js (local storage), api.js, prayer.js, match.js, share.js, sky.js
js/views/             home, prayer, quran, adhkar, wird, tasbih, settings, scan, footer
data/                 surahs, juz, cities, adhkar, corpus (mushaf text and page map)
tools/build-corpus.mjs  builds data/corpus.js from AlQuran Cloud
tests/match.test.mjs  regression tests for the page-matching logic
vendor/tesseract/     Tesseract.js and Arabic language data
fonts/                Amiri and IBM Plex Sans Arabic (woff2)
```

`data/corpus.source.json` is a snapshot of the raw AlQuran Cloud response and `data/corpus.js` is the generated output the app uses.

## Run it locally

```bash
git clone https://github.com/MazenMohamed20/akama-app.git
cd akama-app
python3 -m http.server 8080
```

Open `http://localhost:8080`. Do not open `index.html` from the file system: ES modules and the service worker need an origin.

## Tests

```bash
node tests/match.test.mjs
```

The tests need no network and no browser. They check that the text normaliser and the corpus builder agree, that each fixture page lands on its own page, and that the same holds when the text is rewritten in Farsi letterforms, which a different OCR engine can return.

## Deploy

The live site is a static deploy on Surge:

```bash
surge . akama-app.surge.sh
```

Bump `VERSION` in `sw.js` before each deploy so browsers drop the old cache.

## Status and notes

- Live at <https://akama-app.surge.sh/> and being prepared for Google Play.
- Wasla accuracy depends on photo quality and has not been benchmarked in this repository; only the regression fixtures in `tests/` are included.
- `vendor/tesseract/` and `fonts/` are third-party files with their own licences. Check them before redistributing.

---

## بالعربية

تطبيق ويب عربي (PWA) للصلاة والقرآن والذكر: مواقيت الصلاة والقبلة، المصحف الكريم بالرسم العثماني، أذكار الصباح والمساء، الورد اليومي، المسبحة، و«وصلة»: تصوّر صفحة من مصحفك فيقرأها التطبيق ويعرف صفحتها ويفتحها لك.

## ما يستخدمه

- **مواقيت الصلاة:** [Aladhan](https://api.aladhan.com) — الطريقة الافتراضية الهيئة المصرية العامة للمساحة (method 5)، وقابلة للتغيير من الإعدادات.
- **النص القرآني:** [AlQuran Cloud](https://api.alquran.cloud) بالرسم العثماني، وبيانات السور من [Quran.com](https://api.quran.com).
- **أسماء الأماكن:** Nominatim / OpenStreetMap.
- **التعرّف على الصفحة:** Tesseract.js مع بيانات اللغة العربية داخل المتصفح. الصور لا تُرسل إلى أي خادم؛ القراءة كلها على الجهاز.

## بلا خطوة بناء

ملفات ثابتة فقط: HTML وCSS ووحدات JavaScript (ES modules). لا يوجد bundler ولا compile ولا node_modules وقت التشغيل. ملف `sw.js` يخزّن الواجهة والخطوط والنص القرآني، فيعمل التطبيق دون اتصال بعد أول زيارة.

## التشغيل محليًا

```bash
python3 -m http.server 8080
```

ثم افتح `http://localhost:8080`. لا تفتح `index.html` مباشرة من نظام الملفات: وحدات ES وservice worker تحتاج أصلًا (origin).

## النشر

نسخة ثابتة على Surge:

```bash
surge . akama-app.surge.sh
```

قبل كل نشر يُرفع رقم `VERSION` في `sw.js`، وبذلك يتخلّص المتصفح من الكاش القديم. الموقع المنشور: <https://akama-app.surge.sh/>

## البنية

```
index.html            الواجهة الأولى
sw.js                 service worker (كاش الواجهة + طلب الشبكة للـ API)
manifest.webmanifest  بيانات التثبيت على الشاشة الرئيسية
css/                  app.css ثم redesign.css (الطبقة البصرية الحالية) وfonts.css
js/                   app.js (التوجيه)، store.js (الحفظ المحلي)، api.js، prayer.js، match.js، share.js، sky.js
js/views/             home, prayer, quran, adhkar, wird, tasbih, settings, scan, footer
data/                 surahs.js وjuz.js وcities.js وadhkar.js وcorpus.js (نص المصحف وخريطة الصفحات)
tools/                build-corpus.mjs: يبني data/corpus.js من AlQuran Cloud
tests/                match.test.mjs: اختبارات مطابقة الصفحة
vendor/tesseract/     Tesseract.js وبيانات اللغة العربية
fonts/                Amiri وIBM Plex Sans Arabic (woff2)
```

`data/corpus.source.json` لقطة الرد الخام من AlQuran Cloud، و`data/corpus.js` هو الناتج المستخدم في التطبيق.

## مصادر الطرف الثالث

`vendor/tesseract/` و`fonts/` ملفات طرف ثالث، ولكل منها ترخيصه الأصلي؛ راجع المصدر قبل إعادة التوزيع.



