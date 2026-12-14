/* Hadith — HadeethEnc's collection: the hadith of the day, browse by topic,
   and one hadith in full. Every hadith is shown complete, in the reader's
   language, with its grade, its source line and a link to its page on
   HadeethEnc.com. Nothing here rewrites or trims the text. */

import { state, setSetting } from '../store.js';
import { topbar } from '../ui.js';
import { icon, toAr, escapeHtml, toast } from '../util.js';
import * as HE from '../hadeethenc.js';
import { dailyHadithId } from '../../data/hadith-ids.js';

const LANGS = [{ id: 'ar', label: 'العربية' }, { id: 'en', label: 'English' }];
const langOf = () => (state.settings.hadithLang === 'en' ? 'en' : 'ar');

const T = {
  ar: {
    browse: 'الأحاديث',
    explain: 'الشرح',
    hints: 'الفوائد',
    words: 'معاني الكلمات',
    ref: 'المرجع',
    more: 'المزيد من الأحاديث',
    loading: 'جارٍ التحميل…',
    failed: 'تعذّر تحميل الأحاديث',
    retry: 'إعادة المحاولة',
    empty: 'لا توجد أحاديث في هذا الباب',
    hadith: 'حديث',
    notFound: 'الحديث غير موجود',
    notFoundNote: 'الرقم اللي في الرابط ده مش موجود في الموسوعة. اختار حديث تاني من القائمة.',
    back: 'رجوع للأحاديث',
  },
  en: {
    browse: 'Hadiths',
    explain: 'Explanation',
    hints: 'Benefits',
    words: 'Word meanings',
    ref: 'Reference',
    more: 'More hadiths',
    loading: 'Loading…',
    failed: 'Could not load the hadiths',
    retry: 'Try again',
    empty: 'No hadiths in this category',
    hadith: 'Hadith',
    notFound: 'Hadith not found',
    notFoundNote: 'The number in this link is not in the collection. Pick another hadith from the list.',
    back: 'Back to the hadiths',
  },
};

/** The source line that travels with every hadith, in Arabic and in English. */
function sourceBlock(id, lang) {
  const url = HE.pageUrl(lang, id);
  return `<div class="src">
    <div class="src-ar" dir="rtl">المصدر: HadeethEnc.com · حديث ${toAr(id)}</div>
    <div class="src-en" dir="ltr" lang="en">Source: HadeethEnc.com · hadith ${escapeHtml(id)}</div>
    <a class="src-link" href="${url}" target="_blank" rel="noopener">hadeethenc.com/${lang}/browse/hadith/${escapeHtml(id)}</a>
  </div>`;
}

function gradeLine(item) {
  const bits = [item.attribution, item.grade].filter(Boolean).map(escapeHtml);
  return bits.length ? `<div class="hadith-grade">${bits.join(' · ')}</div>` : '';
}

function hadithCard(item) {
  const dir = item.lang === 'en' ? 'ltr' : 'rtl';
  return `<article class="hadith-card">
    <h2 class="hadith-title" dir="${dir}" lang="${item.lang}">${escapeHtml(item.title)}</h2>
    <p class="hadith-text" dir="${dir}" lang="${item.lang}">${escapeHtml(item.text)}</p>
    ${gradeLine(item)}
    ${sourceBlock(item.id, item.lang)}
  </article>`;
}

function sections(item, t) {
  const out = [];
  if (item.explanation) {
    out.push(`<section class="hadith-sec">
      <h3 class="hadith-sec-title">${t.explain}</h3>
      <p class="hadith-para">${escapeHtml(item.explanation)}</p>
    </section>`);
  }
  if (item.hints.length) {
    out.push(`<section class="hadith-sec">
      <h3 class="hadith-sec-title">${t.hints}</h3>
      <ul class="hadith-list">${item.hints.map((x) => `<li>${escapeHtml(x)}</li>`).join('')}</ul>
    </section>`);
  }
  if (item.words.length) {
    out.push(`<section class="hadith-sec">
      <h3 class="hadith-sec-title">${t.words}</h3>
      <dl class="hadith-words">${item.words.map((w) => `<dt>${escapeHtml(w.word)}</dt><dd>${escapeHtml(w.meaning)}</dd>`).join('')}</dl>
    </section>`);
  }
  if (item.reference) {
    out.push(`<section class="hadith-sec">
      <h3 class="hadith-sec-title">${t.ref}</h3>
      <p class="hadith-ref">${escapeHtml(item.reference)}</p>
    </section>`);
  }
  return out.join('');
}

/* ---------- the hadith of the day (home) ---------- */

export function dailyCard() {
  const id = dailyHadithId();
  return `<section class="section">
    <div class="section-head"><div class="section-label">حديث اليوم</div></div>
    <article class="card hadith-daily" data-daily="${id}">
      <div class="sk" style="height:16px;width:62%"></div>
      <div class="sk" style="height:16px;margin-top:12px"></div>
      <div class="sk" style="height:16px;width:78%;margin-top:12px"></div>
    </article>
  </section>`;
}

export async function hydrateDaily(root) {
  const card = root.querySelector('[data-daily]');
  if (!card) return;
  const id = card.dataset.daily;
  const lang = langOf();
  try {
    const item = await HE.hadith(lang, id);
    if (!card.isConnected) return;
    const dir = lang === 'en' ? 'ltr' : 'rtl';
    card.innerHTML = `
      <p class="hadith-daily-text" dir="${dir}" lang="${lang}">${escapeHtml(item.text)}</p>
      ${gradeLine(item)}
      ${sourceBlock(item.id, lang)}
      <span class="hadith-daily-more">${lang === 'en' ? 'Read the explanation and benefits' : 'اقرأ الشرح والفوائد'} ${icon(lang === 'en' ? 'back' : 'next', 'chev')}</span>`;
    card.classList.add('is-ready');
    card.addEventListener('click', () => { location.hash = `#/hadith/${item.id}`; });
  } catch {
    card.remove();
  }
}

/* ---------- the hadith screen ---------- */

export function render(root) {
  const lang = langOf();
  const t = T[lang];
  const cat = state.settings.hadithCat || '5';
  let page = 1;
  let busy = false;

  root.innerHTML = `
  <div class="screen hadith">
    ${topbar({ title: 'الحديث الشريف', sub: 'موسوعة الأحاديث النبوية المترجمة · HadeethEnc.com' })}
    <div class="screen-body" dir="${lang === 'en' ? 'ltr' : 'rtl'}">
      <div class="chips" id="hLangs">
        ${LANGS.map((l) => `<button class="chip${l.id === lang ? ' is-active' : ''}" data-lang="${l.id}">${l.label}</button>`).join('')}
      </div>
      <div class="chips" id="hCats"></div>
      <section class="rows" id="hList">
        <div class="state-text" style="padding:26px;text-align:center">${t.loading}</div>
      </section>
      <button class="btn btn--ghost btn--block" id="hMore" hidden>${t.more}</button>
      <div class="src src--foot">
        <div class="src-ar">المصدر: HadeethEnc.com — النصوص والأحكام والشرح كما وردت من الموسوعة</div>
        <div class="src-en" dir="ltr" lang="en">Source: HadeethEnc.com — texts, grades and explanations shown complete and unchanged</div>
      </div>
    </div>
  </div>`;

  const listEl = root.querySelector('#hList');
  const catsEl = root.querySelector('#hCats');
  const moreEl = root.querySelector('#hMore');

  const rowsHtml = (rows) => rows.map((r) => `
    <button class="row hadith-row" data-hadith="${escapeHtml(r.id)}">
      <span class="row-main"><span class="row-title" dir="${lang === 'en' ? 'ltr' : 'rtl'}" lang="${lang}">${escapeHtml(r.title)}</span></span>
      <span class="row-end">${icon(lang === 'en' ? 'back' : 'next', 'chev')}</span>
    </button>`).join('');

  async function load(reset) {
    if (busy) return;
    busy = true;
    if (reset) {
      page = 1;
      listEl.innerHTML = `<div class="state-text" style="padding:26px;text-align:center">${t.loading}</div>`;
    }
    try {
      const data = await HE.hadiths(lang, cat, page);
      const html = rowsHtml(data.rows);
      if (reset) listEl.innerHTML = html;
      else listEl.insertAdjacentHTML('beforeend', html);
      moreEl.hidden = data.page >= data.lastPage;
      page = data.page + 1;
    } catch {
      if (reset) {
        listEl.innerHTML = `<div class="state" style="padding:26px">
          <div class="state-title">${t.failed}</div>
          <button class="btn btn--ghost btn--sm" data-act="retry">${t.retry}</button></div>`;
      } else {
        toast(t.failed);
      }
    } finally {
      busy = false;
    }
  }

  async function loadCats() {
    try {
      const all = await HE.categories(lang);
      const top = all.filter((c) => !c.parent);
      catsEl.innerHTML = top.map((c) => `<button class="chip${c.id === cat ? ' is-active' : ''}" data-cat="${c.id}">${escapeHtml(c.title)}</button>`).join('');
    } catch {
      catsEl.innerHTML = '';
    }
  }

  root.addEventListener('click', (e) => {
    const langBtn = e.target.closest('[data-lang]');
    if (langBtn) {
      if (langBtn.dataset.lang === lang) return;
      setSetting('hadithLang', langBtn.dataset.lang);
      return;
    }
    const catBtn = e.target.closest('[data-cat]');
    if (catBtn) {
      if (catBtn.dataset.cat === cat) return;
      setSetting('hadithCat', catBtn.dataset.cat);
      catsEl.querySelectorAll('.chip').forEach((c) => c.classList.toggle('is-active', c === catBtn));
      load(true);
      return;
    }
    const row = e.target.closest('[data-hadith]');
    if (row) { location.hash = `#/hadith/${row.dataset.hadith}`; return; }
    if (e.target.closest('#hMore')) load(false);
    if (e.target.closest('[data-act="retry"]')) load(true);
  });

  load(true);
  loadCats();
}

export function renderOne(root, params) {
  const id = String(params.id || '');
  const lang = langOf();
  const t = T[lang];

  root.innerHTML = `
  <div class="screen hadith-one">
    ${topbar({ title: t.hadith, sub: 'HadeethEnc.com', back: true })}
    <div class="screen-body" id="hOne" dir="${lang === 'en' ? 'ltr' : 'rtl'}">
      <div class="sk" style="height:20px;width:70%"></div>
      <div class="sk" style="height:20px;margin-top:14px"></div>
      <div class="sk" style="height:20px;width:84%;margin-top:14px"></div>
    </div>
  </div>`;

  const body = root.querySelector('#hOne');

  HE.hadith(lang, id)
    .then((item) => {
      if (!body.isConnected) return;
      body.innerHTML = `${hadithCard(item)}${sections(item, t)}`;
      document.title = `${item.title.slice(0, 60)} · ${HE.SOURCE}`;
    })
    .catch((err) => {
      if (!body.isConnected) return;
      /* A hadith number that does not exist answers 404, and no retry can ever
         turn that into a hadith. It gets its own message and a way back; only a
         real failure keeps the retry button. */
      const why = String((err && err.message) || '');
      if (/HTTP 404|no hadith/i.test(why)) {
        body.innerHTML = `<div class="state">
        <div class="state-icon">${icon('info')}</div>
        <div class="state-title">${t.notFound}</div>
        <div class="state-text">${t.notFoundNote}</div>
        <button class="btn btn--ghost btn--sm" data-act="back">${t.back}</button>
      </div>`;
        body.querySelector('[data-act="back"]')?.addEventListener('click', () => { location.hash = '#/hadith'; });
        return;
      }
      body.innerHTML = `<div class="state">
        <div class="state-icon">${icon('info')}</div>
        <div class="state-title">${t.failed}</div>
        <button class="btn btn--ghost btn--sm" data-act="retry">${t.retry}</button>
      </div>`;
      body.querySelector('[data-act="retry"]')?.addEventListener('click', () => renderOne(root, params));
    });
}
