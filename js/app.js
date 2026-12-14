/* أكمة — app shell: boot, routing, tab bar, theme, clock. */

import { load, state, rollDay, refreshTimes, on, setSetting, detectLocation, todayTimes } from './store.js';
import { icon } from './util.js';
import { currentPeriod } from './prayer.js';
import * as homeView from './views/home.js';
import * as prayerView from './views/prayer.js';
import * as quranView from './views/quran.js';
import * as hadithView from './views/hadith.js';
import * as adhkarView from './views/adhkar.js';
import * as wirdView from './views/wird.js';
import * as tasbihView from './views/tasbih.js';
import * as settingsView from './views/settings.js';
import * as scanView from './views/scan.js';
import { BRAND } from './brand.js';

let app = document.getElementById('app');
const tabbar = document.getElementById('tabbar');
const metaTheme = document.getElementById('metaTheme');

const TABS = [
  { id: 'home', hash: '#/', label: 'اليوم', icon: 'today' },
  { id: 'quran', hash: '#/quran', label: 'القرآن', icon: 'quran' },
  { id: 'hadith', hash: '#/hadith', label: 'الحديث', icon: 'hadith' },
  { id: 'adhkar', hash: '#/adhkar', label: 'الأذكار', icon: 'adhkar' },
  { id: 'wird', hash: '#/wird', label: 'الورد', icon: 'wird' },
  { id: 'tasbih', hash: '#/tasbih', label: 'المسبحة', icon: 'tasbih' },
];

const ROUTES = [
  { re: /^\/$/, view: homeView, tab: 'home' },
  { re: /^\/prayer$/, view: prayerView, tab: 'home' },
  { re: /^\/quran$/, view: quranView, fn: 'renderList', tab: 'quran' },
  { re: /^\/quran\/(\d{1,3})$/, view: quranView, fn: 'renderReader', tab: 'quran', full: true, params: ['surah'] },
  { re: /^\/hadith$/, view: hadithView, tab: 'hadith' },
  { re: /^\/hadith\/(\d+)$/, view: hadithView, fn: 'renderOne', tab: 'hadith', full: true, params: ['id'] },
  { re: /^\/adhkar(?:\/(sabah|masaa))?$/, view: adhkarView, tab: 'adhkar', params: ['kind'] },
  { re: /^\/wird$/, view: wirdView, tab: 'wird' },
  { re: /^\/tasbih$/, view: tasbihView, tab: 'tasbih' },
  { re: /^\/scan$/, view: scanView, fn: 'render', tab: 'quran', full: true },
  { re: /^\/settings$/, view: settingsView, tab: '' },
];

let currentView = null;
let currentRoute = null;

/* ---------- theme ---------- */
function applyTheme() {
  const pref = state.settings.theme || 'auto';
  const sysDark = window.matchMedia?.('(prefers-color-scheme: dark)').matches;
  const dark = pref === 'dark' || (pref === 'auto' && sysDark);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  if (metaTheme) metaTheme.setAttribute('content', dark ? '#0A100E' : '#F6F2E8');
}
window.matchMedia?.('(prefers-color-scheme: dark)').addEventListener?.('change', () => {
  if ((state.settings.theme || 'auto') === 'auto') applyTheme();
});
document.addEventListener('themechange', applyTheme);

/* ---------- tab bar ---------- */
function renderTabbar(active) {
  tabbar.innerHTML = `<div class="tabbar-inner" role="navigation" aria-label="أقسام التطبيق">${TABS.map((t) => `
    <button class="tab ${t.id === active ? 'is-active' : ''}" data-nav="${t.hash}" aria-label="${t.label}"${t.id === active ? ' aria-current="page"' : ''}>
      ${icon(t.icon)}<span>${t.label}</span>
    </button>`).join('')}</div>`;
  tabbar.style.display = currentRoute?.full ? 'none' : '';
}

/* ---------- router ---------- */
function parseHash() {
  const raw = (location.hash || '#/').slice(1);
  const [path, qs] = raw.split('?');
  return { path: path || '/', query: new URLSearchParams(qs || '') };
}

function resolve(path) {
  for (const r of ROUTES) {
    const m = path.match(r.re);
    if (m) return { ...r, match: m };
  }
  return ROUTES[0];
}

function paint({ scroll = true } = {}) {
  const { path } = parseHash();
  const r = resolve(path);
  currentRoute = r;

  try { currentView?.destroy?.(); } catch { /* ignore */ }
  document.querySelectorAll('.reader-bar').forEach((n) => n.remove());
  /* the boot overlay lives on body, outside the view root: sweep any faded
     copy before every render so none can survive a swap */
  document.querySelectorAll('.boot.is-off').forEach((n) => n.remove());

  /* A fresh root every paint: view listeners attach to this node, so the old
     node and every handler on it go with it. Nothing piles up. */
  const keepY = window.scrollY;
  const anchor = (() => {
    const a = [...app.querySelectorAll('.ayah')].find((el) => el.getBoundingClientRect().top >= 0);
    return a ? { id: a.id, top: a.getBoundingClientRect().top } : null;
  })();
  const fresh = app.cloneNode(false);
  app.replaceWith(fresh);
  app = fresh;

  const params = {};
  (r.params || []).forEach((p, i) => { params[p] = r.match[i + 1]; });

  /* An in-place repaint (settings change) must not be mistaken for a fresh
     navigation: views that scroll to a saved position check this flag. */
  window.__inPlaceRepaint = !scroll && !!anchor;
  currentView = (r.fn ? r.view[r.fn](app, params) : r.view.render(app, params)) || {};
  renderTabbar(r.tab);
  document.body.classList.toggle('is-reading', !!r.full);
  if (scroll) window.scrollTo(0, 0);
  else requestAnimationFrame(() => {
    const a = anchor && document.getElementById(anchor.id);
    if (a) window.scrollTo(0, window.scrollY + a.getBoundingClientRect().top - anchor.top);
    else window.scrollTo(0, keepY);
  });
  updateTopbarState();
  window.__inPlaceRepaint = false;
}

function navigate(hash) {
  if (location.hash === hash) paint();
  else location.hash = hash;
}

window.addEventListener('hashchange', () => paint());

/* top bar goes solid once the page scrolls */
function updateTopbarState() {
  const bar = app.querySelector('.topbar');
  if (!bar) return;
  bar.classList.toggle('is-scrolled', window.scrollY > 6);
}
window.addEventListener('scroll', updateTopbarState, { passive: true });

/* one delegated handler for navigation and back buttons */
document.addEventListener('click', (e) => {
  // the tab bar lives outside #app, so it is checked separately
  const nav = e.target.closest('[data-nav]');
  if (nav && (app.contains(nav) || tabbar.contains(nav))) { navigate(nav.dataset.nav); return; }
  const surah = e.target.closest('[data-surah]');
  if (surah && app.contains(surah)) { navigate(`#/quran/${surah.dataset.surah}`); return; }
  const themeBtn = e.target.closest('.icon-btn[data-act="theme"]');
  if (themeBtn) {
    const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    setSetting('theme', next);
    applyTheme();
    themeBtn.innerHTML = icon(next === 'dark' ? 'sun' : 'moon');
    return;
  }
  if (e.target.closest('[data-back]')) { history.length > 1 ? history.back() : navigate('#/'); }
});

/* ---------- clock ---------- */
let lastDay = null;
function tick() {
  try { currentView?.update?.(); } catch (err) { console.error(err); }
  try {
    document.documentElement.dataset.period = currentPeriod(todayTimes().minutes, new Date());
  } catch (e) {}
  const d = new Date();
  const key = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
  if (lastDay && lastDay !== key) {
    lastDay = key;
    if (rollDay()) { refreshTimes(); paint({ scroll: false }); }
  }
  lastDay = key;
}

/* ---------- boot ---------- */
function bootScreen() {
  const el = document.createElement('div');
  el.className = 'boot';
  el.innerHTML = `<div class="boot-inner">
    <div class="boot-mark">${icon('rosette')}</div>
    <div class="boot-name">${BRAND.name}</div>
    <div class="boot-sub">مواقيت · قرآن · أذكار</div>
    <div class="boot-line"><i></i></div>
  </div>`;
  document.body.append(el);
  return () => {
    el.classList.add('is-off');
    setTimeout(() => el.remove(), 500);
  };
}

async function boot() {
  const started = performance.now();
  load();
  applyTheme();
  const hideBoot = bootScreen();

  paint();
  renderTabbar(currentRoute?.tab);
  lastDay = (() => { const d = new Date(); return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`; })();

  setInterval(tick, 1000);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      rollDay();
      refreshTimes();
      tick();
    }
  });

  // first run: try the device's own fix; anything else keeps the default place
  if (!state.loc || state.loc.source === 'default') {
    const ip = await Promise.race([
      detectLocation(),
      new Promise((res) => setTimeout(() => res({ ok: false }), 7000)),
    ]);
    if (ip?.ok) paint({ scroll: false });
  }

  /* Never hold the boot screen for the network: the offline engine already
     produced real times, and the API result repaints the screen when it lands. */
  refreshTimes().then(() => paint({ scroll: false })).catch(() => {});
  const wait = Math.max(0, 520 - (performance.now() - started));
  setTimeout(() => {
    hideBoot();
    paint({ scroll: false });
  }, wait);

  const swOk = location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1';
  if ('serviceWorker' in navigator && swOk) {
    navigator.serviceWorker.register('sw.js').catch(() => { /* offline support is optional */ });
  }
}

/* refresh the visible screen when the day's times change underneath it */
on('times', () => {
  const p = parseHash().path;
  if (p === '/' || p === '/prayer') paint({ scroll: false });
});
on('loc', () => paint({ scroll: false }));
on('settings', (key) => {
  if (key === 'theme') applyTheme();
  if (key === 'quranSize' && parseHash().path.startsWith('/quran')) paint({ scroll: false });
  if (key === 'translation' && parseHash().path.startsWith('/quran')) paint({ scroll: false });
  if (key === 'hadithLang' && parseHash().path.startsWith('/hadith')) paint({ scroll: false });
});

document.addEventListener('visibilitychange', () => {
  document.documentElement.dataset.hidden = document.visibilityState === 'hidden' ? 'true' : 'false';
});

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  window.__installPrompt = e;
});

boot();
