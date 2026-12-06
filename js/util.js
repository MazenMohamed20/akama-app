/* Small shared helpers: Arabic numerals, time formatting, DOM, storage. */

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';
export const toAr = (v) => String(v).replace(/\d/g, (d) => AR_DIGITS[d]);

export const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

/** minutes since midnight -> "٥:٠٥" plus meridiem */
export function fmtMinutes(mins, withMeridiem = true) {
  mins = ((mins % 1440) + 1440) % 1440;
  let h = Math.floor(mins / 60);
  const m = Math.round(mins % 60);
  const pm = h >= 12;
  h = h % 12 || 12;
  const t = `${toAr(h)}:${toAr(String(m).padStart(2, '0'))}`;
  return withMeridiem ? `${t} ${pm ? 'م' : 'ص'}` : t;
}

export function fmtClock(d = new Date()) {
  return fmtMinutes(d.getHours() * 60 + d.getMinutes());
}

/* Hours spelled out, so a countdown can never be misread: the Arabic-Indic
   five (٥) and zero (٠) look alike at small sizes, so the hour is a word. */
const HOUR_WORDS = ['', 'ساعة', 'ساعتين', 'ثلاث ساعات', 'أربع ساعات', 'خمس ساعات',
  'ست ساعات', 'سبع ساعات', 'ثماني ساعات', 'تسع ساعات', 'عشر ساعات',
  'إحدى عشرة ساعة', 'اثنتي عشرة ساعة', 'ثلاث عشرة ساعة', 'أربع عشرة ساعة',
  'خمس عشرة ساعة', 'ست عشرة ساعة', 'سبع عشرة ساعة', 'ثماني عشرة ساعة',
  'تسع عشرة ساعة', 'عشرون ساعة', 'إحدى وعشرون ساعة', 'اثنتان وعشرون ساعة',
  'ثلاث وعشرون ساعة', 'أربع وعشرون ساعة'];

/** "خمس ساعات و٢٨ دقيقة" style remaining time. Never prints a zero unit. */
/* The line reads بعد …, which governs the genitive, so every count has to be
   in the genitive form: ساعة / ساعتين / ٣ ساعات / ١١ ساعة, and the same for
   دقيقة / دقيقتين / ٣ دقائق / ١١ دقيقة. */
export function fmtRemaining(mins) {
  mins = Math.max(0, Math.round(mins));
  if (mins < 1) return 'أقل من دقيقة';
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  const hours = h ? (HOUR_WORDS[h] || (h <= 10 ? `${toAr(h)} ساعات` : `${toAr(h)} ساعة`)) : '';
  const minutes = m === 0 ? ''
    : m === 1 ? 'دقيقة'
      : m === 2 ? 'دقيقتين'
        : m <= 10 ? `${toAr(m)} دقائق`
          : `${toAr(m)} دقيقة`;
  if (hours && minutes) return `${hours} و${minutes}`;
  return hours || minutes;
}

/* Arabic counted nouns: 1, 2, 3-10 (plural), 11+ (singular accusative). */
export function ayahWord(n) {
  const v = Math.abs(n);
  if (v === 1) return 'آية';
  if (v === 2) return 'آيتان';
  if (v >= 3 && v <= 10) return 'آيات';
  return 'آية';
}

export const AR_MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
export const AR_WEEKDAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
export const HIJRI_MONTHS = ['محرم', 'صفر', 'ربيع الأول', 'ربيع الآخر', 'جمادى الأولى', 'جمادى الآخرة', 'رجب', 'شعبان', 'رمضان', 'شوال', 'ذو القعدة', 'ذو الحجة'];

export const dayKey = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export function fmtGregorian(d = new Date()) {
  return `${AR_WEEKDAYS[d.getDay()]} ${toAr(d.getDate())} ${AR_MONTHS[d.getMonth()]}`;
}

export function fmtHijri(h) {
  if (!h) return '';
  return `${toAr(h.day)} ${HIJRI_MONTHS[h.month - 1] || ''} ${toAr(h.year)}هـ`;
}

/* ---------- storage ---------- */
const NS = 'sakina.v1.';
export const storage = {
  get(key, fallback = null) {
    try {
      const raw = localStorage.getItem(NS + key);
      return raw === null ? fallback : JSON.parse(raw);
    } catch { return fallback; }
  },
  set(key, value) {
    try { localStorage.setItem(NS + key, JSON.stringify(value)); } catch { /* quota / private mode */ }
  },
  remove(key) {
    try { localStorage.removeItem(NS + key); } catch { /* ignore */ }
  },
};

/* ---------- dom ---------- */
export function h(tag, attrs = {}, children = []) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'html') el.innerHTML = v;
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of [].concat(children)) {
    if (c === null || c === undefined || c === false) continue;
    el.append(c.nodeType ? c : document.createTextNode(String(c)));
  }
  return el;
}

export const icon = (name, cls = '') =>
  `<svg class="${cls}" aria-hidden="true"><use href="#i-${name}"></use></svg>`;

let toastTimer = null;
export function toast(msg, ms = 2400) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.add('is-on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('is-on'), ms);
}

/** Bottom sheet. Returns a close() function. */
export function sheet({ title, sub = '', body }) {
  const root = document.getElementById('sheetRoot');
  const scrim = h('div', { class: 'scrim' });
  const panel = h('div', { class: 'sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': title });
  panel.innerHTML = `
    <div class="sheet-handle"></div>
    <div class="sheet-head"><div class="sheet-title">${title}</div><div class="sheet-sub">${sub}</div></div>
    <div class="sheet-body"></div>`;
  const bodyEl = panel.querySelector('.sheet-body');
  if (typeof body === 'string') bodyEl.innerHTML = body; else if (body) bodyEl.append(body);
  root.append(scrim, panel);
  requestAnimationFrame(() => { scrim.classList.add('is-on'); panel.classList.add('is-on'); });

  let closed = false;
  const close = () => {
    if (closed) return;
    closed = true;
    scrim.classList.remove('is-on');
    panel.classList.remove('is-on');
    document.removeEventListener('keydown', onKey);
    setTimeout(() => { scrim.remove(); panel.remove(); }, 320);
  };
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  document.addEventListener('keydown', onKey);
  scrim.addEventListener('click', close);
  panel.addEventListener('click', (e) => {
    if (e.target.closest('[data-close]')) close();
  });
  return close;
}

export function vibrate(ms = 12) {
  try { navigator.vibrate?.(ms); } catch { /* unsupported */ }
}

/** strip Arabic diacritics and tatweel, for search matching */
export function normalizeAr(s = '') {
  return s
    .replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/[ىیي]/g, 'ي')
    .replace(/[ک]/g, 'ك')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/\s+/g, ' ')
    .trim();
}

export function escapeHtml(s = '') {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
