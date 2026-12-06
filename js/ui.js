/* Shared UI pieces: top bar, empty/error states, option sheets, location picker. */

import { icon, sheet, h, toast, normalizeAr } from './util.js';
import { CITIES } from '../data/cities.js';
import { METHODS } from './prayer.js';
import { state, setSetting, setLocation, detectLocation } from './store.js';

export function topbar({ title = '', sub = '', back = false, right = '', left = '' } = {}) {
  const el = h('header', { class: 'topbar' });
  el.innerHTML = `
    ${back ? `<button class="icon-btn" data-back aria-label="رجوع">${icon('back')}</button>` : (left || '')}
    <div class="topbar-title">${title}${sub ? `<small>${sub}</small>` : ''}</div>
    ${right}
  `;
  return el.outerHTML;
}

export function stateBlock({ iconName = 'info', title, text = '', actionLabel = '', action = '' }) {
  return `<div class="state">
    <div class="state-icon">${icon(iconName)}</div>
    <div class="state-title">${title}</div>
    ${text ? `<div class="state-text">${text}</div>` : ''}
    ${actionLabel ? `<button class="btn btn--ghost btn--sm" data-act="${action}">${actionLabel}</button>` : ''}
  </div>`;
}

/** A list of single-choice options in a bottom sheet. */
export function optionSheet({ title, sub = '', options, value, onPick }) {
  const body = h('div', { class: 'opt-list' });
  body.innerHTML = options.map((o) => `
    <button class="opt ${o.value === value ? 'is-active' : ''}" data-value="${o.value}">
      <span class="tick">${icon('check')}</span>
      <span>${o.label}${o.sub ? `<span class="opt-sub">${o.sub}</span>` : ''}</span>
    </button>`).join('');
  const close = sheet({ title, sub, body });
  body.addEventListener('click', (e) => {
    const btn = e.target.closest('.opt');
    if (!btn) return;
    onPick(btn.dataset.value);
    close();
  });
  return close;
}

export function methodSheet() {
  optionSheet({
    title: 'طريقة حساب المواقيت',
    sub: 'تختلف زوايا الفجر والعشاء بين الجهات',
    value: state.settings.method,
    options: Object.entries(METHODS).map(([key, m]) => ({ value: key, label: m.name })),
    onPick: (v) => { setSetting('method', v); toast('تم تغيير طريقة الحساب'); },
  });
}

export function schoolSheet() {
  optionSheet({
    title: 'مذهب حساب العصر',
    sub: 'يختلف وقت العصر بحسب طول الظل',
    value: state.settings.school,
    options: [
      { value: 'shafi', label: 'الجمهور (الشافعي والمالكي والحنبلي)', sub: 'ظل المثل' },
      { value: 'hanafi', label: 'الحنفي', sub: 'ظل المثلين' },
    ],
    onPick: (v) => { setSetting('school', v); toast('تم تحديث وقت العصر'); },
  });
}

export function locationSheet() {
  const body = h('div', { class: 'stack--tight' });
  body.innerHTML = `
    <div class="inset-note" style="margin-bottom:10px">
      ${icon('pin')}
      <div>الموقع الحالي: <b>${state.loc.name}</b><br>
      <span class="muted">${state.loc.lat.toFixed(3)}° , ${state.loc.lng.toFixed(3)}°</span></div>
    </div>
    <button class="btn btn--primary btn--block" data-act="detect">${icon('compass')} تحديد موقعي تلقائيًا</button>
    <div class="divider" style="margin:14px 0 8px"></div>
    <div class="search" style="margin-bottom:6px">
      ${icon('search')}
      <input type="search" placeholder="ابحث عن مدينة" id="citySearch" autocomplete="off">
    </div>
    <div class="opt-list" id="cityList" style="max-height:42vh;overflow:auto"></div>`;
  const close = sheet({ title: 'الموقع', sub: 'المواقيت تُحسب لإحداثيات المكان', body });

  const list = body.querySelector('#cityList');
  const input = body.querySelector('#citySearch');
  const renderList = (q = '') => {
    const nq = normalizeAr(q);
    const items = CITIES.filter((c) => !nq || normalizeAr(c.name).includes(nq)).slice(0, 60);
    list.innerHTML = items.length
      ? items.map((c) => `<button class="opt" data-lat="${c.lat}" data-lng="${c.lng}" data-name="${c.name}">
          <span class="tick">${icon('check')}</span><span>${c.name}</span></button>`).join('')
      : `<div class="state-text" style="padding:12px">لا توجد مدينة بهذا الاسم</div>`;
  };
  renderList();

  input.addEventListener('input', () => renderList(input.value));
  list.addEventListener('click', (e) => {
    const btn = e.target.closest('.opt');
    if (!btn) return;
    setLocation({ lat: Number(btn.dataset.lat), lng: Number(btn.dataset.lng), name: btn.dataset.name, source: 'manual' });
    toast(`تم تحديد ${btn.dataset.name}`);
    close();
  });
  body.addEventListener('click', async (e) => {
    if (!e.target.closest('[data-act="detect"]')) return;
    const btn = e.target.closest('[data-act="detect"]');
    btn.disabled = true;
    btn.textContent = 'جارٍ تحديد الموقع…';
    const r = await detectLocation();
    btn.disabled = false;
    if (r.ok) {
      toast(r.approximate ? `تم التحديد تقريبًا: ${r.name}` : `تم تحديد ${r.name}`);
      close();
    } else {
      btn.innerHTML = `${icon('compass')} تحديد موقعي تلقائيًا`;
      toast('تعذّر الوصول إلى الموقع. اختر مدينتك من القائمة.');
    }
  });
  return close;
}

export function themeToggleButton() {
  const isDark = document.documentElement.dataset.theme === 'dark';
  return `<button class="icon-btn" data-act="theme" aria-label="تبديل المظهر">${icon(isDark ? 'sun' : 'moon')}</button>`;
}

export function bindThemeToggle(root) {
  root.addEventListener('click', (e) => {
    if (!e.target.closest('[data-act="theme"]')) return;
    const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    setSetting('theme', next);
    document.dispatchEvent(new CustomEvent('themechange'));
  });
}
