/* Adhkar — morning and evening, one dhikr at a time, counted as you go. */

import { state, adhkarState, saveAdhkar, todayTimes } from '../store.js';
import { ADHKAR } from '../../data/adhkar.js';
import { currentPeriod } from '../prayer.js';
import { toAr, icon, vibrate, toast } from '../util.js';
import { topbar } from '../ui.js';

function suggestedKind() {
  const p = currentPeriod(todayTimes().minutes, new Date());
  return p === 'night' || p === 'fajr' || p === 'morning' ? 'sabah' : 'masaa';
}

export function render(root, params) {
  let kind = params.kind === 'sabah' || params.kind === 'masaa' ? params.kind : suggestedKind();
  let advanceTimer = null;

  function paint() {
    const list = ADHKAR[kind];
    const st = adhkarState(kind);
    const total = list.length;
    const idx = Math.min(st.idx, total - 1);
    const item = list[idx];
    const done = st.done || st.idx >= total;
    const pct = done ? 100 : Math.round((st.idx / total) * 100);
    const rep = item?.repeat || 1;
    const fill = done ? 1 : Math.min(1, st.count / rep);

    root.innerHTML = `
    <div class="screen adhkar">
      ${topbar({ title: 'الأذكار', sub: kind === 'sabah' ? 'أذكار الصباح' : 'أذكار المساء' })}
      <div class="screen-body">
        <div class="seg">
          <button data-kind="sabah" class="${kind === 'sabah' ? 'is-active' : ''}">الصباح</button>
          <button data-kind="masaa" class="${kind === 'masaa' ? 'is-active' : ''}">المساء</button>
        </div>

        ${done ? `
          <section class="card done-card">
            <div class="done-mark">${icon('check')}</div>
            <div class="done-title">اكتملت أذكار ${kind === 'sabah' ? 'الصباح' : 'المساء'}</div>
            <div class="done-text">تقبّل الله منك. أعد الأذكار متى شئت.</div>
            <div class="done-ayah">﴿ أَلَا بِذِكْرِ اللَّهِ تَطْمَئِنُّ الْقُلُوبُ ﴾</div>
            <button class="btn btn--ghost btn--sm" data-act="restart" style="margin-top:18px">${icon('reset')} إعادة من البداية</button>
          </section>`
        : `
          <div class="adhkar-progress">
            <span class="n">${toAr(idx + 1)} من ${toAr(total)}</span>
            <span class="bar"><i style="width:${pct}%"></i></span>
          </div>

          <section class="dhikr-card">
            <div class="dhikr-top">
              <span class="dhikr-label">${item.label || 'ذكر'}</span>
              ${rep > 1 ? `<span class="dhikr-rep">تُقال ${toAr(rep)} مرات</span>` : `<span class="dhikr-rep">تُقال مرة</span>`}
            </div>
            <div class="dhikr-text">${item.text}</div>
          </section>

          <button class="count-btn" data-act="count" style="--f:${fill}">
            <span class="fill"></span>
            <span>${st.count > 0 ? 'أتممت' : 'اضغط للعد'}</span>
            <span class="count-num">${toAr(st.count)} من ${toAr(rep)}</span>
          </button>

          <div class="adhkar-nav">
            <button class="btn btn--ghost btn--sm" data-act="prev" ${idx === 0 ? 'disabled' : ''}>${icon('back')} السابق</button>
            <button class="btn btn--ghost btn--sm" data-act="next">التالي ${icon('next')}</button>
          </div>`}

        <p class="footer-note">نُقلت نصوص الأذكار كما هي دون تغيير · تُحفظ تلقائيًا في جهازك</p>
      </div>
    </div>`;

    bind();
  }

  function bind() {
    root.querySelectorAll('[data-kind]').forEach((b) =>
      b.addEventListener('click', () => { kind = b.dataset.kind; paint(); }));

    const countBtn = root.querySelector('[data-act="count"]');
    if (countBtn) {
      countBtn.addEventListener('click', () => {
        const list = ADHKAR[kind];
        const st = { ...adhkarState(kind) };
        const rep = list[st.idx]?.repeat || 1;
        st.count += 1;
        vibrate(10);
        if (st.count >= rep) {
          st.idx += 1;
          st.count = 0;
          if (st.idx >= list.length) { st.done = true; st.idx = list.length; }
          saveAdhkar(kind, st);
          clearTimeout(advanceTimer);
          advanceTimer = setTimeout(paint, 320);
          return;
        }
        saveAdhkar(kind, st);
        countBtn.style.setProperty('--f', String(Math.min(1, st.count / rep)));
        countBtn.querySelector('.count-num').textContent = `${toAr(st.count)} من ${toAr(rep)}`;
        countBtn.querySelector('span:nth-child(2)').textContent = 'أتممت';
      });
    }

    root.querySelector('[data-act="next"]')?.addEventListener('click', () => {
      const list = ADHKAR[kind];
      const st = { ...adhkarState(kind), idx: Math.min(adhkarState(kind).idx + 1, list.length), count: 0 };
      if (st.idx >= list.length) st.done = true;
      saveAdhkar(kind, st);
      paint();
    });

    root.querySelector('[data-act="prev"]')?.addEventListener('click', () => {
      const st = { ...adhkarState(kind), idx: Math.max(0, adhkarState(kind).idx - 1), count: 0, done: false };
      saveAdhkar(kind, st);
      paint();
    });

    root.querySelector('[data-act="restart"]')?.addEventListener('click', () => {
      saveAdhkar(kind, { idx: 0, count: 0, done: false });
      toast('بدأت من جديد');
      paint();
    });
  }

  paint();
  return {
    destroy() { clearTimeout(advanceTimer); },
  };
}
