/* Quran — the index of 114 surahs and the reader. */

import { state, saveQuran, setSetting } from '../store.js';
import { SURAHS } from '../../data/surahs.js';
import { fetchSurah } from '../api.js';
import { ayahWord, toAr, icon, normalizeAr, toast, sheet, h, vibrate } from '../util.js';
import { topbar, stateBlock } from '../ui.js';
import { openShareSheet } from '../share.js';
import { juzOf } from '../juz.js';

let readerToken = 0;

/* ---------- index ---------- */

export function renderList(root) {
  const last = SURAHS.find((s) => s.n === state.quran.surah) || SURAHS[0];
  const rows = SURAHS.map((s) => `
    <button class="surah-row" data-surah="${s.n}">
      <span class="surah-num">${toAr(s.n)}</span>
      <span class="row-main">
        <span class="surah-name">سورة ${s.name}</span>
        <span class="surah-meta">${s.place} · ${toAr(s.ayahs)} ${ayahWord(s.ayahs)}</span>
      </span>
      <span class="surah-page">يبدأ ص ${toAr(s.start)}</span>
    </button>`).join('');

  root.innerHTML = `
  <div class="screen quran">
    ${topbar({ title: 'القرآن الكريم', sub: '١١٤ سورة · ٦٢٣٦ آية' })}
    <div class="screen-body">
      <button class="card read-card" data-surah="${last.n}">
        <div class="read-card-top">
          <div>
            <div class="read-surah">متابعة القراءة</div>
            <div class="read-meta">سورة ${last.name} · الآية ${toAr(state.quran.ayah)} · الجزء ${toAr(juzOf(last.n, state.quran.ayah))}</div>
          </div>
          <span class="row-end">${icon('next', 'chev')}</span>
        </div>
      </button>

      <a class="card scan-card" href="#/scan">
        <div class="read-card-top">
          <div>
            <div class="read-surah">وصلة</div>
            <div class="read-meta">صوّر صفحة من مصحفك ويقرأها ويوصلك بموضعك</div>
            <div class="read-state">شغّالة · تقراها وتفتح صفحتها في المصحف</div>
          </div>
          <span class="row-end">${icon('camera', 'chev')}</span>
        </div>
      </a>

      <div class="search">
        ${icon('search')}
        <input type="search" id="surahSearch" placeholder="ابحث باسم السورة أو رقمها" autocomplete="off" inputmode="search">
      </div>

      <section class="rows" id="surahList">${rows}</section>
      <p class="footer-note">النص بالرسم العثماني · AlQuran Cloud</p>
    </div>
  </div>`;

  const listEl = root.querySelector('#surahList');
  const input = root.querySelector('#surahSearch');
  input.addEventListener('input', () => {
    const q = normalizeAr(input.value);
    const num = /^\d+$/.test(input.value.trim()) ? Number(input.value.trim()) : null;
    const items = SURAHS.filter((s) => !q || normalizeAr(s.name).includes(q) || s.n === num);
    listEl.innerHTML = items.length
      ? items.map((s) => `
        <button class="surah-row" data-surah="${s.n}">
          <span class="surah-num">${toAr(s.n)}</span>
          <span class="row-main">
            <span class="surah-name">سورة ${s.name}</span>
            <span class="surah-meta">${s.place} · ${toAr(s.ayahs)} ${ayahWord(s.ayahs)}</span>
          </span>
          <span class="surah-page">يبدأ ص ${toAr(s.start)}</span>
        </button>`).join('')
      : `<div class="state-text" style="padding:26px;text-align:center">لا توجد سورة بهذا الاسم</div>`;
  });
}

/* ---------- reader ---------- */

export function renderReader(root, params) {
  const n = Math.min(114, Math.max(1, Number(params.surah) || 1));
  const my = ++readerToken;
  const meta = SURAHS.find((s) => s.n === n);
  let ayahList = [];

  root.innerHTML = `
  <div class="screen reader">
    ${topbar({
      title: `سورة ${meta.name}`,
      sub: `${meta.place} · ${toAr(meta.ayahs)} ${ayahWord(meta.ayahs)} · يبدأ ص ${toAr(meta.start)}`,
      back: true,
      right: `<div class="topbar-acts"><a class="icon-btn" href="#/scan" aria-label="صوّر صفحتك">${icon('camera')}</a><button class="icon-btn" data-act="share" aria-label="مشاركة الآية">${icon('share')}</button><button class="icon-btn" data-act="size" aria-label="حجم الخط"><span style="font-family:var(--font-display);font-size:16px">أ</span></button></div>`,
    })}
    <div class="reader-progress"><i></i></div>
    <div class="screen-body" id="readerBody">
      <div class="reader-head">
        <div class="ornament"><i></i>${icon('star8')}<i></i></div>
      </div>
      <div class="quran" style="--q-size:${state.settings.quranSize}px">
        ${Array.from({ length: 6 }).map(() => `<div class="sk" style="height:26px;margin:14px 0"></div>`).join('')}
      </div>
    </div>
  </div>
  <div class="reader-bar">
    <button class="btn btn--ghost btn--sm btn--icon" data-surah="${Math.max(1, n - 1)}" ${n === 1 ? 'disabled' : ''} aria-label="السورة السابقة">${icon('back')}</button>
    <button class="btn btn--ghost btn--sm" data-act="bookmark">${icon('bookmark')} حفظ الموضع</button>
    <button class="btn btn--primary btn--sm" data-surah="${Math.min(114, n + 1)}" ${n === 114 ? 'disabled' : ''}>${icon('next')} التالية</button>
  </div>`;

  const body = root.querySelector('#readerBody');
  const quranEl = body.querySelector('.quran');
  const bar = root.querySelector('.reader-bar');
  const progress = root.querySelector('.reader-progress i');

  const inPlace = !!window.__inPlaceRepaint;

  const onScroll = () => {
    const doc = document.documentElement;
    const max = doc.scrollHeight - window.innerHeight;
    const p = max > 0 ? Math.min(1, window.scrollY / max) : 0;
    if (progress) progress.style.width = `${p * 100}%`;
  };
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  fetchSurah(n)
    .then((surah) => {
      if (my !== readerToken) return;
      const showBasmala = n !== 1 && n !== 9;
      const ayahs = surah.ayahs.map((a) => {
        const marked = a.num === state.quran.ayah ? ' is-marked' : '';
        return `<span class="ayah${marked}" id="ayah-${a.num}">${a.text} <span class="ayah-num${marked}" data-ayah="${a.num}">${toAr(a.num)}</span> </span>`;
      }).join('');

      ayahList = surah.ayahs.map((a) => ({ num: a.num, text: a.text }));
      quranEl.innerHTML = `${showBasmala ? `<div class="basmala">بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ</div>` : ''}${ayahs}`;

      if (!inPlace && state.quran.ayah > 1 && state.quran.surah === n) {
        const el = document.getElementById(`ayah-${state.quran.ayah}`);
        if (el) {
          const top = el.getBoundingClientRect().top + window.scrollY - 150;
          window.scrollTo({ top, behavior: 'auto' });
          toast(`استأنفت من الآية ${toAr(state.quran.ayah)}`);
        }
      }
      onScroll();
    })
    .catch(() => {
      if (my !== readerToken) return;
      body.innerHTML = stateBlock({
        iconName: 'info',
        title: 'تعذّر تحميل السورة',
        text: 'تحقّق من الاتصال بالإنترنت ثم أعد المحاولة. السور التي فتحتها سابقًا تُحفظ للقراءة دون اتصال.',
        actionLabel: 'إعادة المحاولة',
        action: 'retry',
      });
      body.querySelector('[data-act="retry"]')?.addEventListener('click', () => renderReader(root, { surah: n }));
    });

  const savePosition = (ayah) => {
    saveQuran({ surah: n, ayah });
  };

  quranEl.addEventListener('click', (e) => {
    const num = e.target.closest('.ayah-num');
    if (!num) return;
    const ayah = Number(num.dataset.ayah);
    savePosition(ayah);
    quranEl.querySelectorAll('.ayah.is-marked, .ayah-num.is-marked').forEach((el) => el.classList.remove('is-marked'));
    const target = document.getElementById(`ayah-${ayah}`);
    target?.classList.add('is-marked');
    target?.querySelector('.ayah-num')?.classList.add('is-marked');
    vibrate(8);
    toast(`حُفظ الموضع عند الآية ${toAr(ayah)}`);
  });

  root.addEventListener('click', (e) => {
    if (e.target.closest('[data-act="bookmark"]')) {
      const ayah = currentVisibleAyah(quranEl) || state.quran.ayah || 1;
      savePosition(ayah);
      toast(`حُفظ الموضع عند الآية ${toAr(ayah)}`);
      return;
    }
    if (e.target.closest('[data-act="share"]')) {
      if (!ayahList.length) { toast('انتظر حتى تُحمَّل السورة'); return; }
      /* the ayah at the top of what the reader can see is the one they are
         reading; the middle of the viewport ran ahead of it by two, and the
         sheet names the ayah either way before anything is shared */
      const at = currentVisibleAyah(quranEl) || state.quran.ayah || ayahAtMiddle(quranEl) || 1;
      openShareSheet({ surahName: meta.name, ayahs: ayahList, start: at });
      return;
    }
    if (e.target.closest('[data-act="size"]')) {
      /* The reader repaints on a size change; paint({scroll:false}) already
         pins the first visible ayah, so nothing extra is needed here. */
      sizeSheet();
    }
  });

  return {
    destroy() {
      readerToken += 1;
      window.removeEventListener('scroll', onScroll);
      bar?.remove();
    },
  };
}

/** The ayah nearest the middle of the screen: what the reader is looking at. */
function ayahAtMiddle(quranEl) {
  const mid = window.innerHeight / 2;
  let best = null;
  let bestD = Infinity;
  for (const node of quranEl.querySelectorAll('.ayah')) {
    const r = node.getBoundingClientRect();
    if (r.bottom < 0 || r.top > window.innerHeight) continue;
    const d = Math.abs((r.top + r.bottom) / 2 - mid);
    if (d < bestD) { bestD = d; best = node; }
  }
  return best ? Number(best.id.replace('ayah-', '')) : null;
}

/** The first ayah whose box starts near the top of the viewport. */
function currentVisibleAyah(quranEl) {
  const nodes = quranEl.querySelectorAll('.ayah');
  let best = null;
  for (const node of nodes) {
    const r = node.getBoundingClientRect();
    if (r.bottom > 120) { best = Number(node.id.replace('ayah-', '')); break; }
  }
  return best;
}

export function sizeSheet(onDone) {
  const body = h('div', { class: 'opt-list' });
  const sizes = [22, 26, 30, 34, 38];
  body.innerHTML = sizes.map((s) => `
    <button class="opt ${state.settings.quranSize === s ? 'is-active' : ''}" data-size="${s}" aria-label="حجم ${toAr(s)}">
      <span class="tick">${icon('check')}</span>
      <span style="font-family:var(--font-quran);font-size:${Math.min(s, 26)}px">بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ</span>
    </button>`).join('');
  const close = sheet({ title: 'حجم خط المصحف', sub: 'اختر ما يريح عينك', body });
  body.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-size]');
    if (!btn) return;
    const size = Number(btn.dataset.size);
    setSetting('quranSize', size);
    close();
    onDone?.(size);
  });
}
