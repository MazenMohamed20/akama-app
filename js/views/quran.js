/* Quran — the index of 114 surahs and the reader.
   The Arabic text is the app's own (AlQuran Cloud / Quran.com); a translation
   of the meanings from QuranEnc.com can be laid under each ayah, always with
   its translation name, its version number and its source line. */

import { state, saveQuran, setSetting } from '../store.js';
import { SURAHS } from '../../data/surahs.js';
import { fetchSurah } from '../api.js';
import { translations, findTranslation, surahTranslation } from '../quranenc.js';
import { ayahWord, toAr, icon, normalizeAr, escapeHtml, toast, sheet, h, vibrate } from '../util.js';
import { topbar, stateBlock } from '../ui.js';
import { openShareSheet } from '../share.js';
import { juzOf } from '../juz.js';

let readerToken = 0;

/* ---------- index ---------- */

export function renderList(root) {
  const last = SURAHS.find((s) => s.n === state.quran.surah) || SURAHS[0];
  const trName = state.settings.translationName || '';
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
          </div>
          <span class="row-end">${icon('camera', 'chev')}</span>
        </div>
      </a>

      <div class="rows">
        <button class="row tr-row" data-act="translation">
          <span class="row-icon">${icon('globe')}</span>
          <span class="row-main">
            <span class="row-title">ترجمة المصحف</span>
            <span class="row-meta">${trName ? escapeHtml(trName) : 'ترجمة معاني القرآن تحت كل آية · QuranEnc.com'}</span>
          </span>
          <span class="row-end">${icon('next', 'chev')}</span>
        </button>
      </div>

      <div class="search">
        ${icon('search')}
        <input type="search" id="surahSearch" placeholder="ابحث باسم السورة أو رقمها" autocomplete="off" inputmode="search">
      </div>

      <section class="rows" id="surahList">${rows}</section>
      <p class="footer-note">النص بالرسم العثماني · AlQuran Cloud${trName ? `<br>الترجمة · ${escapeHtml(trName)} · QuranEnc.com` : ''}</p>
    </div>
  </div>`;

  root.addEventListener('click', (e) => {
    if (e.target.closest('[data-act="translation"]')) translationSheet();
  });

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
  const trKey = state.settings.translation || '';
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
      <div class="tr-bar" id="trBar"></div>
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
  const trBar = root.querySelector('#trBar');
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

  /* the bar above the text: either the way in, or the attribution of the
     translation on screen, always in Arabic and in English */
  const paintTrBar = (trMeta, failed) => {
    if (!trBar) return;
    if (!trKey) {
      trBar.innerHTML = `<button class="chip tr-chip" data-act="translation">${icon('globe')}<span>ترجمة المصحف</span></button>`;
      return;
    }
    const titleAr = trMeta ? trMeta.titleAr : (state.settings.translationName || '');
    const titleEn = trMeta ? trMeta.titleEn : '';
    const ver = trMeta ? trMeta.version : '';
    trBar.innerHTML = `<div class="tr-src">
      <div class="tr-src-main">
        <div class="tr-src-ar">الترجمة: <bdi>${escapeHtml(titleAr)}</bdi>${ver ? ` · إصدار ${escapeHtml(ver)}` : ''}</div>
        <div class="tr-src-ar2">المصدر: QuranEnc.com</div>
        <div class="tr-src-en" dir="ltr" lang="en">Source: QuranEnc.com${titleEn ? ` · ${escapeHtml(titleEn)}` : ''}${ver ? ` · version ${escapeHtml(ver)}` : ''}</div>
      </div>
      <button class="tr-change" data-act="translation">تغيير</button>
    </div>${failed ? `<div class="tr-warn">${icon('info')}<span>تعذّر تحميل الترجمة الآن. النص العربي كما هو، والترجمة تعود عند عودة الاتصال.</span></div>` : ''}`;
  };
  paintTrBar(null, false);

  /* With a translation on, each ayah is its own block: the Arabic first, the
     translation under it. Without one the reader keeps its single justified
     mushaf page. */
  const renderAyat = (surah) => {
    const showBasmala = n !== 1 && n !== 9;
    const basmala = showBasmala ? `<div class="basmala">بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ</div>` : '';
    const markedOf = (num) => (num === state.quran.ayah ? ' is-marked' : '');

    if (trKey) {
      quranEl.innerHTML = `${basmala}${surah.ayahs.map((a) => {
        const marked = markedOf(a.num);
        return `<div class="ayah-block" id="ayah-${a.num}">
          <span class="ayah${marked}">${a.text} <span class="ayah-num${marked}" data-ayah="${a.num}">${toAr(a.num)}</span></span>
        </div>`;
      }).join('')}`;
    } else {
      quranEl.innerHTML = `${basmala}${surah.ayahs.map((a) => {
        const marked = markedOf(a.num);
        return `<span class="ayah${marked}" id="ayah-${a.num}">${a.text} <span class="ayah-num${marked}" data-ayah="${a.num}">${toAr(a.num)}</span> </span>`;
      }).join('')}`;
    }

    ayahList = surah.ayahs.map((a) => ({ num: a.num, text: a.text }));

    if (!inPlace && state.quran.ayah > 1 && state.quran.surah === n) {
      const el = document.getElementById(`ayah-${state.quran.ayah}`);
      if (el) {
        const top = el.getBoundingClientRect().top + window.scrollY - 150;
        window.scrollTo({ top, behavior: 'auto' });
        toast(`استأنفت من الآية ${toAr(state.quran.ayah)}`);
      }
    }
    onScroll();
  };

  /* Translations land after the Arabic is on screen, so the Quran text never
     waits on QuranEnc, and the translation text is inserted exactly as the API
     returned it. */
  const fillTranslations = (tr, trMeta) => {
    const dir = trMeta?.dir || 'ltr';
    const iso = trMeta?.iso || '';
    for (const row of tr.ayahs) {
      const block = quranEl.querySelector(`#ayah-${row.aya}`);
      if (!block || !row.text) continue;
      const p = document.createElement('p');
      p.className = 'ayah-tr';
      p.setAttribute('dir', dir);
      p.setAttribute('lang', iso);
      p.textContent = row.text;
      block.append(p);
    }

    const notes = tr.ayahs.filter((r) => r.footnotes && r.footnotes.trim());
    const foot = trMeta
      ? `<div class="tr-foot src">
          <div class="src-ar">ترجمة معاني القرآن: <bdi>${escapeHtml(trMeta.titleAr)}</bdi> · إصدار ${escapeHtml(trMeta.version)} — المصدر: QuranEnc.com</div>
          <div class="src-en" dir="ltr" lang="en">Translation of the meanings: ${escapeHtml(trMeta.titleEn)} · version ${escapeHtml(trMeta.version)} — Source: QuranEnc.com</div>
          <a class="src-link" href="https://quranenc.com" target="_blank" rel="noopener">quranenc.com</a>
        </div>`
      : '';

    quranEl.insertAdjacentHTML('beforeend', `${notes.length ? `<section class="tr-notes">
      <div class="tr-notes-title">حواشي الترجمة</div>
      ${notes.map((x) => `<div class="tr-note">
        <span class="tr-note-aya">الآية ${toAr(x.aya)}</span>
        <span class="tr-note-text" dir="${dir}" lang="${iso}">${escapeHtml(x.footnotes)}</span>
      </div>`).join('')}
    </section>` : ''}${foot}`);
  };

  (async () => {
    let surah;
    try {
      surah = await fetchSurah(n);
    } catch {
      if (my !== readerToken) return;
      body.innerHTML = stateBlock({
        iconName: 'info',
        title: 'تعذّر تحميل السورة',
        text: 'تحقّق من الاتصال بالإنترنت ثم أعد المحاولة. السور التي فتحتها سابقًا تُحفظ للقراءة دون اتصال.',
        actionLabel: 'إعادة المحاولة',
        action: 'retry',
      });
      body.querySelector('[data-act="retry"]')?.addEventListener('click', () => renderReader(root, { surah: n }));
      return;
    }
    if (my !== readerToken) return;
    renderAyat(surah);

    if (!trKey) return;
    try {
      const [items, tr] = await Promise.all([translations(), surahTranslation(trKey, n)]);
      if (my !== readerToken) return;
      const trMeta = findTranslation(items, trKey);
      paintTrBar(trMeta, false);
      fillTranslations(tr, trMeta);
    } catch {
      if (my !== readerToken) return;
      paintTrBar(null, true);
    }
  })();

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
    if (e.target.closest('[data-act="translation"]')) {
      translationSheet();
      return;
    }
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

/* ---------- translation picker ---------- */

const langLabel = (iso) => {
  try {
    return new Intl.DisplayNames(['ar'], { type: 'language' }).of(iso) || iso;
  } catch {
    return iso;
  }
};

export function translationSheet() {
  const body = h('div', { class: 'tr-sheet' });
  body.innerHTML = `<div class="chips" id="trLangs"></div><div class="opt-list" id="trOpts"><div class="state-text" style="padding:18px">جارٍ تحميل الترجمات…</div></div>`;
  const close = sheet({
    title: 'الترجمة',
    sub: 'ترجمات QuranEnc.com · باسم كل ترجمة وإصدارها ومصدرها',
    body,
  });

  const chips = body.querySelector('#trLangs');
  const opts = body.querySelector('#trOpts');
  const current = state.settings.translation || '';
  let items = [];
  let iso = '';

  const paintOpts = () => {
    const rows = iso ? items.filter((t) => t.iso === iso) : items;
    opts.innerHTML = `
      <button class="opt${!current ? ' is-active' : ''}" data-key="">
        <span class="tick">${icon('check')}</span>
        <span>بدون ترجمة<span class="opt-sub">النص العربي فقط</span></span>
      </button>
      ${rows.map((t) => `<button class="opt${t.key === current ? ' is-active' : ''}" data-key="${escapeHtml(t.key)}">
        <span class="tick">${icon('check')}</span>
        <span>${escapeHtml(t.titleAr)}<span class="opt-sub" dir="ltr" lang="en">${escapeHtml(t.titleEn)} · v${escapeHtml(t.version)}</span></span>
      </button>`).join('')}`;
  };

  const paintChips = () => {
    const seen = new Map();
    for (const t of items) seen.set(t.iso, (seen.get(t.iso) || 0) + 1);
    const isos = [...seen.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map((e) => e[0]);
    chips.innerHTML = `<button class="chip${iso ? '' : ' is-active'}" data-iso="">الكل</button>` +
      isos.map((code) => `<button class="chip${code === iso ? ' is-active' : ''}" data-iso="${escapeHtml(code)}">${escapeHtml(langLabel(code))}</button>`).join('');
  };

  translations()
    .then((list) => {
      items = list;
      const cur = items.find((t) => t.key === current);
      iso = cur ? cur.iso : 'en';
      paintChips();
      paintOpts();
    })
    .catch(() => {
      opts.innerHTML = `<div class="state-text" style="padding:18px">تعذّر تحميل قائمة الترجمات. تحقّق من الاتصال ثم أعد المحاولة.</div>`;
    });

  chips.addEventListener('click', (e) => {
    const chip = e.target.closest('[data-iso]');
    if (!chip) return;
    iso = chip.dataset.iso;
    paintChips();
    paintOpts();
  });

  opts.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-key]');
    if (!btn) return;
    const key = btn.dataset.key;
    const t = items.find((x) => x.key === key);
    /* the name goes in first: setting the key repaints the reader, and the
       reader reads both */
    setSetting('translationName', t ? t.titleAr : '');
    setSetting('translation', key);
    close();
    toast(key ? 'تم تفعيل الترجمة' : 'النص العربي فقط');
  });

  return close;
}
