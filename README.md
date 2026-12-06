# أكمة

تطبيق ويب عربي (PWA) للصلاة والقرآن والذكر: مواقيت الصلاة والقبلة، المصحف الكريم بالرسم العثماني، أذكار الصباح والمساء، الورد اليومي، المسبحة، و«وصلة»: تصوّر صفحة من مصحفك فيقرأها التطبيق ويعرف صفحتها والآيات اللي فيها ويفتحها لك.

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

## ملاحظة

`ara.traineddata` في الجذر نسخة غير مستخدمة (التطبيق يستخدم `vendor/tesseract/ara.traineddata.gz`)، ويمكن حذفها.
