/* Settings — where the app is told what to do. */

import { state, setSetting, resetAllProgress } from '../store.js';
import { METHODS } from '../prayer.js';
import { toAr, icon, toast, sheet, h } from '../util.js';
import { topbar, locationSheet, methodSheet, schoolSheet } from '../ui.js';
import { translationSheet } from './quran.js';
import { BRAND } from '../brand.js';

const THEME_OPTS = [
  { value: 'auto', label: 'تلقائي' },
  { value: 'light', label: 'فاتح' },
  { value: 'dark', label: 'ليلي' },
];

const WIRD_OPTS = [1, 2, 4, 10, 20];
const SIZE_OPTS = [22, 26, 30, 34, 38];

const THEME_NOTE = { auto: 'يتبع إعداد الجهاز', light: 'ورق ونهار', dark: 'أهدأ للعين' };

function choose({ group, title, note, options, value }) {
  return `
    <div class="set-choose">
      <div class="set-main">
        <span class="set-title">${title}</span>
        <span class="set-note">${note}</span>
      </div>
      <div class="set-opts" role="group" aria-label="${title}">
        ${options.map((o) => `<button class="set-opt${String(o.value) === String(value) ? ' is-on' : ''}"
          data-set="${group}" data-v="${o.value}">${o.label}</button>`).join('')}
      </div>
    </div>`;
}

function row({ act, title, note, value }) {
  return `
    <button class="set-row" data-act="${act}">
      <span class="set-main">
        <span class="set-title">${title}</span>
        <span class="set-note">${note}</span>
      </span>
      <span class="set-val">${value}</span>
      <span class="set-chev">${icon('next', 'chev')}</span>
    </button>`;
}

export function render(root) {
  const s = state.settings;
  const theme = document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';

  root.innerHTML = `
  <div class="screen settings">
    ${topbar({ title: 'الإعدادات', sub: 'التطبيق كما تريده', back: true })}
    <div class="screen-body">

      <section class="set-sec">
        <h2 class="set-label">المواقيت</h2>
        <div class="card set-card">
          ${row({
            act: 'location',
            title: 'الموقع',
            note: 'تُحسب عليه المواقيت والتاريخ الهجري',
            value: state.loc.name,
          })}
          ${row({
            act: 'method',
            title: 'طريقة حساب المواقيت',
            note: 'الهيئة التي تُعتمد في الفجر والعشاء',
            value: METHODS[s.method]?.name || '',
          })}
          ${row({
            act: 'school',
            title: 'مذهب العصر',
            note: 'الجمهور: الظل مثل الشيء · الحنفي: مثليه',
            value: s.school === 'hanafi' ? 'الحنفي' : 'الجمهور',
          })}
        </div>
      </section>

      <section class="set-sec">
        <h2 class="set-label">المصحف والورد</h2>
        <div class="card set-card">
          ${choose({
            group: 'wirdSize',
            title: 'ورد اليوم',
            note: 'صفحات المصحف كل يوم',
            options: WIRD_OPTS.map((n) => ({ value: n, label: toAr(n) })),
            value: s.wirdSize,
          })}
          ${row({
            act: 'translation',
            title: 'ترجمة المصحف',
            note: 'تُعرض تحت كل آية مع اسم الترجمة وإصدارها · QuranEnc.com',
            value: s.translationName || 'بدون',
          })}
          ${choose({
            group: 'quranSize',
            title: 'حجم خط المصحف',
            note: `المقاس الحالي ${toAr(s.quranSize)}`,
            options: SIZE_OPTS.map((n) => ({ value: n, label: toAr(n) })),
            value: s.quranSize,
          })}
        </div>
      </section>

      <section class="set-sec">
        <h2 class="set-label">المظهر</h2>
        <div class="card set-card">
          ${choose({
            group: 'theme',
            title: 'الوضع',
            note: THEME_NOTE[s.theme] || '',
            options: THEME_OPTS,
            value: s.theme,
          })}
          <div class="set-row set-row--quiet" style="cursor:default">
            <span class="set-main">
              <span class="set-title">الوضع المعروض الآن</span>
              <span class="set-note">حسب إعداد الجهاز والوقت</span>
            </span>
            <span class="set-val">${theme === 'dark' ? 'ليلي' : 'فاتح'}</span>
            <span></span>
          </div>
          ${window.__installPrompt ? `
          <button class="set-row" data-act="install">
            <span class="set-main">
              <span class="set-title">تثبيت ${BRAND.name}</span>
              <span class="set-note">أضفها إلى شاشتك الرئيسية وتعمل دون اتصال</span>
            </span>
            <span class="set-val">تثبيت</span>
            <span class="set-chev">${icon('next', 'chev')}</span>
          </button>` : ''}
        </div>
      </section>

      <section class="set-sec">
        <h2 class="set-label">التقدّم</h2>
        <div class="card set-card">
          <button class="set-row set-row--quiet" data-act="reset">
            <span class="set-main">
              <span class="set-title">تصفير التقدّم</span>
              <span class="set-note">عدّاد الأذكار والورد والمسبحة لليوم</span>
            </span>
            <span class="set-val">تصفير</span>
            <span class="set-chev">${icon('next', 'chev')}</span>
          </button>
        </div>
      </section>

      <section class="set-sec">
        <h2 class="set-label">عن التطبيق</h2>
        <div class="card set-about">
          <div class="set-brand">
            <span class="set-brand-name">${BRAND.name}</span>
            <span class="set-brand-latin">${BRAND.latin}</span>
          </div>
          <p class="set-para">${BRAND.tagline}. تطبيق مجاني بلا إعلانات ولا تتبّع، يعمل دون اتصال بعد أول زيارة، ويمكن تثبيته على الشاشة الرئيسية.</p>
          <div class="set-src">
            <a class="set-src-row" href="https://aladhan.com" target="_blank" rel="noopener">
              <b>المواقيت والتاريخ الهجري</b><span>Aladhan</span></a>
            <a class="set-src-row" href="https://alquran.cloud" target="_blank" rel="noopener">
              <b>النص القرآني</b><span>AlQuran Cloud · Quran.com</span></a>
            <a class="set-src-row" href="https://quranenc.com" target="_blank" rel="noopener">
              <b>ترجمات معاني القرآن</b><span>QuranEnc.com</span></a>
            <a class="set-src-row" href="https://hadeethenc.com" target="_blank" rel="noopener">
              <b>الأحاديث وشرحها</b><span>HadeethEnc.com</span></a>
            <a class="set-src-row" href="https://www.openstreetmap.org" target="_blank" rel="noopener">
              <b>أسماء الأماكن</b><span>OpenStreetMap</span></a>
            <div class="set-src-row">
              <b>الخطوط</b><span>Amiri · IBM Plex Sans Arabic</span></div>
          </div>
          <p class="set-fine">ترجمات معاني القرآن من QuranEnc.com والأحاديث من HadeethEnc.com تُعرض كاملة كما وردت، باسم كل ترجمة وإصدارها وذكر المصدر عند المحتوى. والمحتوى كله مجاني بلا إعلانات.</p>
          <p class="set-fine">الحساب الفلكي الاحتياطي يعمل على الجهاز عند انقطاع الشبكة، وقد يختلف دقيقة أو دقيقتين عن الجهة الرسمية.</p>
        </div>
      </section>

      <p class="footer-note">${BRAND.name} · ${BRAND.tagline}</p>
    </div>
  </div>`;

  /* render() is called again after a setting changes, so the click handler has
     to replace the previous one instead of stacking another copy: a stacked
     copy opens the same sheet once per render. */
  if (root.__setClick) root.removeEventListener('click', root.__setClick);
  const onClick = (e) => {
    const setBtn = e.target.closest('[data-set]');
    if (setBtn) {
      const key = setBtn.dataset.set;
      const raw = setBtn.dataset.v;
      const value = key === 'theme' ? raw : Number(raw);
      if (String(state.settings[key]) === String(value)) return;
      setSetting(key, value);
      if (key === 'wirdSize') toast('تم تحديث مقدار الورد');
      if (key === 'quranSize') toast(`حجم الخط ${toAr(value)}`);
      render(root);
      return;
    }

    const act = e.target.closest('[data-act]')?.dataset.act;
    if (!act) return;
    if (act === 'location') locationSheet();
    else if (act === 'translation') translationSheet();
    else if (act === 'method') methodSheet();
    else if (act === 'school') schoolSheet();
    else if (act === 'install') {
      const p = window.__installPrompt;
      if (p) { p.prompt(); p.userChoice?.then(() => { window.__installPrompt = null; }); }
    } else if (act === 'reset') {
      const body = h('div', { class: 'stack' });
      body.innerHTML = `
        <p class="state-text" style="margin:0 0 8px">سيتم تصفير عدّاد الأذكار والورد والمسبحة لليوم. لا يمكن التراجع.</p>
        <button class="btn btn--primary btn--block" data-close>نعم، صفّر التقدّم</button>
        <button class="btn btn--ghost btn--block" data-cancel>إلغاء</button>`;
      const close = sheet({ title: 'تصفير التقدّم', body });
      body.querySelector('[data-close]').addEventListener('click', () => {
        resetAllProgress();
        close();
        toast('تم تصفير التقدّم');
        render(root);
      });
      body.querySelector('[data-cancel]').addEventListener('click', close);
    }
  };
  root.__setClick = onClick;
  root.addEventListener('click', onClick);
}
