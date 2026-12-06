/* Daily wird — real mushaf pages, one portion a day, resuming where you stopped. */

import { state, wirdPages, saveWird } from '../store.js';
import { fetchPage } from '../api.js';
import { toAr, icon, toast } from '../util.js';
import { topbar, stateBlock } from '../ui.js';
import { SURAHS } from '../../data/surahs.js';

let token = 0;

const surahName = (n) => SURAHS.find((s) => s.n === n)?.name || '';

/* Arabic counts need their noun: صفحتان, ٣ صفحات, ١١ صفحة */
function pagesLeft(n) {
  if (n <= 0) return 'اكتمل ورد اليوم';
  if (n === 1) return 'صفحة واحدة متبقية';
  if (n === 2) return 'صفحتان متبقيتان';
  if (n <= 10) return `${toAr(n)} صفحات متبقية`;
  return `${toAr(n)} صفحة متبقية`;
}

export function render(root) {
  const my = ++token;
  const pages = wirdPages();
  const size = pages.length;
  const done = state.wird.done || state.wird.idx >= size;
  const idx = Math.min(state.wird.idx, size - 1);
  const page = pages[idx];
  const tomorrow = ((state.wird.start - 1 + size) % 604) + 1;

  const segs = Array.from({ length: size }, (_, i) => `<i class="${i < state.wird.idx || done ? 'on' : ''}"></i>`).join('');

  root.innerHTML = `
  <div class="screen wird">
    ${topbar({ title: 'الورد اليومي', sub: done ? 'اكتمل ورد اليوم' : `صفحة المصحف ${toAr(page)}` })}
    <div class="screen-body">
      <section class="card wird-head-card">
        <div class="wird-head">
          <div>
            <div class="wird-count">${toAr(Math.min(state.wird.idx, size))} <small>/ ${toAr(size)}</small></div>
            <div class="wird-sub">${done ? 'أتممت ورد اليوم' : `الصفحة ${toAr(idx + 1)} من ${toAr(size)} · مصحف ص ${toAr(page)}`}</div>
          </div>
          <span class="row-badge ${done ? 'row-badge--ok' : ''}">${done ? 'تم' : `${toAr(Math.round((state.wird.idx / size) * 100))}%`}</span>
        </div>
        <div class="segbar">${segs}</div>
      </section>

      <div id="wirdContent"></div>

      ${done ? `
        <p class="footer-note">غدًا يبدأ الورد من صفحة ${toAr(tomorrow)} تلقائيًا</p>
      ` : `
        <div class="adhkar-nav">
          <button class="btn btn--ghost btn--sm" data-act="prev" ${idx === 0 ? 'disabled' : ''}>${icon('next')} الصفحة السابقة</button>
          <button class="btn btn--primary btn--sm" data-act="next">أتممت الصفحة ${icon('check')}</button>
        </div>`}
    </div>
  </div>`;

  const content = root.querySelector('#wirdContent');

  if (done) {
    content.innerHTML = `
      <section class="card done-card">
        <div class="done-mark">${icon('book-open')}</div>
        <div class="done-title">اكتمل ورد اليوم</div>
        <div class="done-text">قرأت ${toAr(size)} ${size === 1 ? 'صفحة' : 'صفحات'} من المصحف.<br>بارك الله فيك.</div>
        <div class="done-ayah">﴿ وَرَتِّلِ الْقُرْآنَ تَرْتِيلًا ﴾</div>
        <button class="btn btn--ghost btn--sm" data-act="restart" style="margin-top:18px">${icon('reset')} إعادة ورد اليوم</button>
      </section>`;
  } else {
    content.innerHTML = `<section class="card wird-page">
      <div class="card-head">
        <div class="card-title">صفحة ${toAr(page)}</div>
        <div class="tiny muted">${pagesLeft(size - idx)}</div>
      </div>
      <div class="quran" style="--q-size:${Math.max(21, state.settings.quranSize - 2)}px">
        ${Array.from({ length: 7 }).map(() => `<div class="sk" style="height:24px;margin:12px 0"></div>`).join('')}
      </div>
    </section>`;

    fetchPage(page)
      .then((p) => {
        if (my !== token) return;
        let html = '';
        p.ayahs.forEach((a) => {
          if (a.first) {
            html += `<div class="surah-sep"><span class="line"></span><span class="name">سورة ${surahName(a.surah) || a.surahName}</span><span class="line"></span></div>`;
            if (a.surah !== 1 && a.surah !== 9) html += `<div class="basmala">بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ</div>`;
          }
          html += `<span class="ayah">${a.text} <span class="ayah-num" style="cursor:default">${toAr(a.num)}</span> </span>`;
        });
        content.querySelector('.quran').innerHTML = html;
      })
      .catch(() => {
        if (my !== token) return;
        content.innerHTML = `<section class="card">${stateBlock({
          iconName: 'info',
          title: 'تعذّر تحميل الصفحة',
          text: 'الورد يعتمد على نص المصحف من الشبكة في أول قراءة، ثم يُحفظ في جهازك.',
          actionLabel: 'إعادة المحاولة',
          action: 'retry',
        })}</section>`;
        content.querySelector('[data-act="retry"]')?.addEventListener('click', () => render(root));
      });
  }

  root.addEventListener('click', (e) => {
    if (e.target.closest('[data-act="next"]')) {
      const nextIdx = state.wird.idx + 1;
      saveWird({ idx: nextIdx, done: nextIdx >= size });
      if (nextIdx >= size) toast('اكتمل ورد اليوم');
      render(root);
    } else if (e.target.closest('[data-act="prev"]')) {
      saveWird({ idx: Math.max(0, state.wird.idx - 1), done: false });
      render(root);
    } else if (e.target.closest('[data-act="restart"]')) {
      saveWird({ idx: 0, done: false });
      render(root);
    }
  });

  return { destroy() { token += 1; } };
}
