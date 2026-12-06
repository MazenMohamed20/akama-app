/* Tasbih — a tactile counter for dhikr. */

import { state, saveTasbih } from '../store.js';
import { toAr, icon, vibrate } from '../util.js';
import { topbar } from '../ui.js';

const DHIKR = [
  'سُبْحَانَ اللَّهِ',
  'الْحَمْدُ لِلَّهِ',
  'اللَّهُ أَكْبَرُ',
  'لَا إِلَٰهَ إِلَّا اللَّهُ',
  'سُبْحَانَ اللَّهِ وَبِحَمْدِهِ',
  'أَسْتَغْفِرُ اللَّهَ',
  'لَا حَوْلَ وَلَا قُوَّةَ إِلَّا بِاللَّهِ',
  'اللَّهُمَّ صَلِّ عَلَى مُحَمَّدٍ',
];

const TARGETS = [33, 99, 100];

export function render(root) {
  const t = state.tasbih;
  const dhikr = DHIKR[t.dhikr] || DHIKR[0];
  const target = t.target || 33;
  const pct = Math.min(1, t.count / target);
  const R = 48;
  const C = 2 * Math.PI * R;

  root.innerHTML = `
  <div class="screen tasbih">
    ${topbar({ title: 'المسبحة', sub: 'عدّاد التسبيح' })}
    <div class="screen-body">
      <div class="chips" id="dhikrChips">
        ${DHIKR.map((d, i) => `<button class="chip ${i === t.dhikr ? 'is-active' : ''}" data-dhikr="${i}" style="font-family:var(--font-quran)">${d}</button>`).join('')}
      </div>

      <div class="tasbih-stage${t.count ? '' : ' is-zero'}">
        <button class="tasbih-btn" data-act="tap" aria-label="عدّ التسبيح">
          <svg class="tasbih-ring" viewBox="0 0 100 100">
            <circle class="bg" cx="50" cy="50" r="${R}"></circle>
            <circle class="fg" cx="50" cy="50" r="${R}" stroke-dasharray="${C.toFixed(2)}" stroke-dashoffset="${(C * (1 - pct)).toFixed(2)}"></circle>
          </svg>
          <span class="inner">
            <span class="tasbih-dhikr">${dhikr}</span>
            <span class="tasbih-count" id="tasbihCount">${toAr(t.count)}</span>
            <span class="tasbih-target">من ${toAr(target)}</span>
          </span>
        </button>
      </div>

      <div class="tasbih-meta">
        <div><b id="roundsVal">${t.rounds ? toAr(t.rounds) : '—'}</b><span>جولة مكتملة</span></div>
        <div><b id="leftVal">${toAr(Math.max(0, target - t.count))}</b><span>متبقٍ في الجولة</span></div>
      </div>

      <div class="section">
        <div class="section-head"><div class="section-label">الهدف</div></div>
        <div class="chips" id="targetChips">
          ${TARGETS.map((v) => `<button class="chip ${v === target ? 'is-active' : ''}" data-target="${v}">${toAr(v)}</button>`).join('')}
        </div>
      </div>

      <button class="btn btn--ghost btn--sm btn--block" data-act="reset">${icon('reset')} تصفير العدّاد</button>
      <p class="footer-note">يُحفظ عدّادك في جهازك ويبدأ من جديد كل يوم</p>
    </div>
  </div>`;

  const btn = root.querySelector('[data-act="tap"]');
  const countEl = root.querySelector('#tasbihCount');
  const stageEl = root.querySelector('.tasbih-stage');
  const ring = root.querySelector('.tasbih-ring .fg');
  const roundsEl = root.querySelector('#roundsVal');
  /* a row that scrolls fades on whichever end has more behind it, so a clipped
     word reads as "more to come" rather than a broken fragment */
  const chipRows = [...root.querySelectorAll('.chips')];
  const edge = (el) => {
    const max = el.scrollWidth - el.clientWidth;
    const x = Math.abs(el.scrollLeft);
    el.style.setProperty('--fade-r', x > 2 ? '26' : '0');
    el.style.setProperty('--fade-l', x < max - 2 ? '26' : '0');
  };
  chipRows.forEach((el) => {
    edge(el);
    el.addEventListener('scroll', () => edge(el), { passive: true });
  });
  setTimeout(() => chipRows.forEach(edge), 400);
  addEventListener('resize', () => chipRows.forEach(edge), { passive: true });
  const leftEl = root.querySelector('#leftVal');
  const targetEl = root.querySelector('.tasbih-target');

  const paint = () => {
    const s = state.tasbih;
    const tg = s.target || 33;
    const p = Math.min(1, s.count / tg);
    countEl.textContent = toAr(s.count);
    if (stageEl) stageEl.classList.toggle('is-zero', s.count === 0);
    targetEl.textContent = `من ${toAr(tg)}`;
    ring.setAttribute('stroke-dashoffset', (C * (1 - p)).toFixed(2));
    roundsEl.textContent = s.rounds ? toAr(s.rounds) : '—';
    leftEl.textContent = toAr(Math.max(0, tg - s.count));
  };

  btn.addEventListener('click', () => {
    const s = { ...state.tasbih };
    const tg = s.target || 33;
    s.count += 1;
    if (s.count >= tg) { s.rounds = (s.rounds || 0) + 1; s.count = 0; }
    saveTasbih(s);
    vibrate(s.count === 0 ? 26 : 10);
    paint();
  });

  const chipRow = root.querySelector('#dhikrChips');
  chipRow.scrollLeft = 0;
  requestAnimationFrame(() => { chipRow.scrollLeft = 0; });

  chipRow.addEventListener('click', (e) => {
    const b = e.target.closest('[data-dhikr]');
    if (!b) return;
    saveTasbih({ dhikr: Number(b.dataset.dhikr), count: 0 });
    render(root);
  });

  root.querySelector('#targetChips').addEventListener('click', (e) => {
    const b = e.target.closest('[data-target]');
    if (!b) return;
    saveTasbih({ target: Number(b.dataset.target), count: 0 });
    render(root);
  });

  root.querySelector('[data-act="reset"]').addEventListener('click', () => {
    saveTasbih({ count: 0, rounds: 0 });
    paint();
  });
}
