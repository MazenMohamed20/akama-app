/* Home — the day at a glance. */

import { state, todayTimes, nextPrayerNow, adhkarStatus, wirdPages, foreignClock } from '../store.js';
import { PRAYERS, PRAYER_AR, METHODS } from '../prayer.js';
import { fmtMinutes, toAr, fmtRemaining, fmtHijri, fmtGregorian, icon } from '../util.js';
import { themeToggleButton, locationSheet } from '../ui.js';
import { SURAHS } from '../../data/surahs.js';
import { BRAND } from '../brand.js';
import { footerHtml } from './footer.js';
import { dailyCard, hydrateDaily } from './hadith.js';
import { skyHtml, skyUpdate } from '../sky.js';

/* Where the day has got to, on the rail's own scale. The six columns are evenly
   spaced, so the bronze has to be measured between columns rather than by clock
   minutes, or it drifts past the column it belongs to. 0 = at Fajr, 1 = at Isha. */
function railPos(times, now) {
  const keys = PRAYERS;
  let i = -1;
  for (let k = 0; k < keys.length; k += 1) if (times.minutes[keys[k]] <= now) i = k;
  if (i < 0) return 0;
  if (i >= keys.length - 1) return 1;
  const a = times.minutes[keys[i]];
  const b = times.minutes[keys[i + 1]];
  const frac = Math.max(0, Math.min(1, (now - a) / Math.max(1, b - a)));
  return (i + frac) / (keys.length - 1);
}

function railHtml(times, next, now) {
  const pct = railPos(times, now) * 100;
  const items = PRAYERS.map((key) => {
    const at = times.minutes[key];
    const cls = key === next.key ? 'is-next' : (at <= now ? 'is-past' : '');
    return `<div class="rail-item ${cls}">
      <div class="rail-dot"></div>
      <div class="rail-name">${PRAYER_AR[key]}</div>
      <div class="rail-time">${fmtMinutes(at)}</div>
    </div>`;
  }).join('');
  return `<div class="rail"><div class="rail-fill" style="--p:${pct.toFixed(2)}%"></div>${items}</div>`;
}

/* ---------- the dial card ----------
   The day as one instrument: a circle that carries the sky's arc, the six
   prayers on the rim, and the next prayer alone in the middle. The sun sits
   where the clock has actually got to, never rounded to the next prayer. */
const DIAL = (() => {
  try { return new URLSearchParams(location.search).get('card') !== 'hero'; } catch { return true; }
})();
const DIAL_W = 358;
const DIAL_CY = 168;
const DIAL_R = 150;

const dialDeg = (m) => (((m / 1440) * 360) + 180) % 360;
function dialPt(deg, r) {
  const a = (deg * Math.PI) / 180;
  return [(DIAL_W / 2 + r * Math.sin(a)).toFixed(2), (DIAL_CY - r * Math.cos(a)).toFixed(2)];
}
function dialArc(d1, d2, r) {
  let end = d2;
  while (end <= d1) end += 360;
  const [x1, y1] = dialPt(d1, r);
  const [x2, y2] = dialPt(end, r);
  return `M${x1},${y1} A${r},${r} 0 ${end - d1 > 180 ? 1 : 0} 1 ${x2},${y2}`;
}

/* faint dust in the part of the day that has not happened yet: six specks on
   the ring, small enough to read as grain on paper rather than as a control */
const DUST = [20, 38, 58, 80, 104, 126];
const DUST_R = [6, 9, 5, 8, 6, 7];
function dustDots(dNow) {
  return DUST.map((k, i) => {
    const [x, y] = dialPt(dNow + k, DIAL_R - DUST_R[i]);
    return [x, y, i === 2 ? 1.35 : 1.0];
  });
}

/* The sky's colour at this minute, between the anchors the day actually has.
   Real minutes, not a mood: dawn runs from fajr to sunrise, the day cools
   towards asr, the gold comes before maghrib, and night holds from isha to
   fajr. Interpolated once per paint; nothing here runs per frame. */
function skyAt(t, now) {
  const anchors = [
    [0, [42, 47, 74]],
    [t.fajr, [74, 74, 110]],
    [t.sunrise, [192, 138, 98]],
    [t.dhuhr, [168, 188, 200]],
    [t.asr, [192, 160, 112]],
    [t.maghrib, [180, 113, 63]],
    [t.isha, [58, 58, 88]],
    [1440, [42, 47, 74]],
  ];
  let i = 0;
  while (i < anchors.length - 2 && now >= anchors[i + 1][0]) i += 1;
  const [m0, c0] = anchors[i];
  const [m1, c1] = anchors[i + 1];
  const k = Math.max(0, Math.min(1, (now - m0) / Math.max(1, m1 - m0)));
  const mix = c0.map((v, j) => Math.round(v + (c1[j] - v) * k));
  return `rgb(${mix[0]} ${mix[1]} ${mix[2]})`;
}

function dialInner(times, next, now, hijri, place) {
  const t = times.minutes;
  const dNow = dialDeg(now);
  const trail = dialArc(dialDeg(t.sunrise), dNow, DIAL_R);
  const ahead = dialArc(dNow, dNow + 132, DIAL_R);
  /* the last stretch of the lived arc stays at full bronze and the rest of it
     settles back, so the trail dissolves into the morning instead of ending */
  const head = dialArc(dNow - 26, dNow, DIAL_R);
  const dust = dustDots(dNow);
  const [sx, sy] = dialPt(dNow, DIAL_R);

  const ticks = PRAYERS.map((key) => {
    const d = dialDeg(t[key]);
    const isNext = key === next.key;
    const [x1, y1] = dialPt(d, DIAL_R - (isNext ? 12 : 7));
    const [x2, y2] = dialPt(d, DIAL_R - 1.5);
    const [lx, ly] = dialPt(d, DIAL_R - 30);
    return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="var(${isNext ? '--dial-tick-on' : '--dial-tick'})" stroke-width="${isNext ? 1.8 : 1}" stroke-linecap="round"/>`
      + `<text class="dial-rim${isNext ? ' is-next' : ''}" x="${lx}" y="${ly}" text-anchor="middle">${PRAYER_AR[key]}</text>`;
  }).join('');

  /* the elapsed arc is one path, reused by the glow under it, the glint that
     travels along it, and the sun that rides its end. pathLength=100 lets the
     entrance draw it with stroke-dashoffset and nothing else. */
  const svg = `<svg class="dial-svg" viewBox="0 0 ${DIAL_W} 336" aria-hidden="true">
    <defs>
      <linearGradient id="dialFade" x1="${sx}" y1="${sy}" x2="${(DIAL_W - sx).toFixed(2)}" y2="${(2 * DIAL_CY - sy).toFixed(2)}" gradientUnits="userSpaceOnUse">
        <stop offset="0" class="dial-fade-a"/>
        <stop offset=".45" class="dial-fade-b"/>
        <stop offset="1" class="dial-fade-c"/>
      </linearGradient>
      <radialGradient id="dialHalo">
        <stop offset="0" class="dial-halo-a"/>
        <stop offset=".55" class="dial-halo-b"/>
        <stop offset="1" class="dial-halo-c"/>
      </radialGradient>
    </defs>
    <circle cx="${DIAL_W / 2}" cy="${DIAL_CY}" r="${DIAL_R}" fill="none" stroke="var(--dial-ring)" stroke-width="1"/>
    <path class="dial-ahead" d="${ahead}" fill="none" stroke="url(#dialFade)" stroke-width="1.4"/>
    <path d="${dialArc(dialDeg(t.sunrise), dialDeg(t.maghrib), DIAL_R)}" fill="none" stroke="var(--dial-day)" stroke-width="1.2"/>
    <path class="dial-glow" d="${trail}" pathLength="100" fill="none" stroke="var(--dial-glow)" stroke-width="9" stroke-linecap="round"/>
    <path class="dial-arc" d="${trail}" pathLength="100" fill="none" stroke="var(--dial-trail)" stroke-width="2.4" stroke-linecap="round"/>
    <path class="dial-head" d="${head}" fill="none" stroke="var(--dial-trail)" stroke-width="2.4" stroke-linecap="round"/>
    ${dust.map(([x, y, r]) => `<circle class="dial-dust" cx="${x}" cy="${y}" r="${r}"/>`).join('')}
    <path class="dial-glint" d="${trail}" pathLength="100" fill="none" stroke="var(--dial-glint)" stroke-width="2.4" stroke-linecap="round"/>
    <g class="dial-sun-g" style="offset-path:path('${trail}')">
      <circle class="dial-halo" r="17" fill="url(#dialHalo)"/>
      <circle class="dial-sun" r="5.2" fill="var(--dial-sun)"/>
    </g>
    ${ticks}
  </svg>`;

  const first = PRAYERS[0];
  const last = PRAYERS[PRAYERS.length - 1];
  return `<div class="dial-date">${hijri}<span class="dial-place">${place || times.place || ''}</span></div>
    <div class="dial-wrap">
      ${svg}
      <div class="dial-core">
        <div class="dial-name">${PRAYER_AR[next.key]}</div>
        <div class="dial-time">${fmtMinutes(next.at)}</div>
        <div class="dial-count">بعد ${fmtRemaining(next.remaining)}</div>
      </div>
    </div>
    <div class="dial-span">${PRAYER_AR[first]} ${fmtMinutes(t[first])} <i>–</i> ${PRAYER_AR[last]} ${fmtMinutes(t[last])}</div>`;
}

function dialCard(times, next, now, hijri) {
  return `<section class="dial-card is-enter" id="dialCard" data-next="${next.key}" data-hijri="${hijri}" style="--dial-sky:${skyAt(times.minutes, now)}">${dialInner(times, next, now, hijri, times.place)}</section>`;
}

/* One minute later the card is not rebuilt: the arc's d, the sun's offset path,
   the forward fade and the countdown are edited in place, so the arc creeps and
   nothing on the card restarts. A prayer change is structural, so that repaints
   the card once with the cross-fade class. */
function updateDial(card, t, n, nm, hijri) {
  const nextKey = n.key;
  if (card.dataset.next !== nextKey || card.dataset.hijri !== hijri) {
    card.innerHTML = dialInner(t, n, nm, hijri, t.place);
    card.dataset.next = nextKey;
    card.dataset.hijri = hijri;
    card.classList.remove('is-change');
    void card.offsetWidth;
    card.classList.add('is-change');
    card.addEventListener('animationend', () => card.classList.remove('is-change'), { once: true });
    return;
  }
  const trail = dialArc(dialDeg(t.minutes.sunrise), dialDeg(nm), DIAL_R);
  card.querySelectorAll('.dial-arc, .dial-glow, .dial-glint').forEach((p) => p.style.setProperty('d', `path("${trail}")`));
  const headPath = card.querySelector('.dial-head');
  if (headPath) headPath.style.setProperty('d', `path("${dialArc(dialDeg(nm) - 26, dialDeg(nm), DIAL_R)}")`);
  card.querySelectorAll('.dial-dust').forEach((c, i) => {
    const [x, y] = dialPt(dialDeg(nm) + DUST[i], DIAL_R - DUST_R[i]);
    c.setAttribute('cx', x); c.setAttribute('cy', y);
  });
  const sun = card.querySelector('.dial-sun-g');
  if (sun) sun.style.setProperty('offset-path', `path('${trail}')`);
  const ahead = card.querySelector('.dial-ahead');
  if (ahead) {
    ahead.style.setProperty('d', `path("${dialArc(dialDeg(nm), dialDeg(nm) + 132, DIAL_R)}")`);
    const [sx, sy] = dialPt(dialDeg(nm), DIAL_R);
    const g = card.querySelector('#dialFade');
    if (g) { g.setAttribute('x1', sx); g.setAttribute('y1', sy); g.setAttribute('x2', (DIAL_W - sx).toFixed(2)); g.setAttribute('y2', (2 * DIAL_CY - sy).toFixed(2)); }
  }
  const count = card.querySelector('.dial-count');
  if (count) count.textContent = `بعد ${fmtRemaining(n.remaining)}`;
  const time = card.querySelector('.dial-time');
  if (time) time.textContent = fmtMinutes(n.at);
}


export function render(root) {
  const times = todayTimes();
  const next = nextPrayerNow();
  const now = next.at - next.remaining;
  const hijri = fmtHijri(times.hijri);
  const foreign = foreignClock();

  const wSize = state.settings.wirdSize;
  const wDone = state.wird.idx;
  const wirdPct = Math.round((wDone / wSize) * 100);
  const wirdMeta = state.wird.done || wDone >= wSize
    ? 'اكتمل ورد اليوم'
    : `الصفحة ${toAr(Math.min(wDone + 1, wSize))} من ${toAr(wSize)} · مصحف ص ${toAr(wirdPages()[Math.min(wDone, wSize - 1)])}`;

  const sabah = adhkarStatus('sabah');
  const masaa = adhkarStatus('masaa');

  const adhkarRow = (kind, title, st) => {
    const badge = !st.badge ? ''
      : st.phase === 'done' ? '<span class="row-badge row-badge--ok">تم</span>'
        : `<span class="row-badge">${st.badge}</span>`;
    const meta = st.meta;
    return `<button class="row" data-nav="#/adhkar/${kind}">
      <span class="row-icon">${icon('adhkar')}</span>
      <span class="row-main">
        <span class="row-title">${title}</span>
        <span class="row-meta">${meta}</span>
      </span>
      <span class="row-end">${badge}${icon('next', 'chev')}</span>
    </button>`;
  };

  const lastSurah = SURAHS.find((s) => s.n === state.quran.surah) || SURAHS[0];
  const readPct = Math.round((state.quran.ayah / lastSurah.ayahs) * 100);

  root.innerHTML = `
  <div class="screen home">
    <header class="topbar">
      <div class="wordmark">${icon('rosette', 'mark')}${BRAND.name}</div>
      <div style="flex:1"></div>
      <button class="icon-btn" data-nav="#/settings" aria-label="الإعدادات">${icon('sliders')}</button>
      ${themeToggleButton()}
    </header>

    <div class="screen-body">
      ${DIAL ? dialCard(times, next, now, hijri || fmtGregorian()) : `
      <section class="hero" data-nav="#/prayer">
        <div class="hero-top">
          <button class="loc-chip" data-act="location">${icon('pin')}<span>${times.place}</span></button>
          <div class="hero-date">${hijri || fmtGregorian()}</div>
        </div>
        ${skyHtml(times)}
        <div class="hero-body" id="heroBody">
          <div class="hero-eyebrow">الصلاة القادمة</div>
          <div class="hero-line">
            <div class="hero-prayer" id="heroPrayer">${PRAYER_AR[next.key]}</div>
            <div class="hero-time" id="heroTime">${fmtMinutes(next.at)}</div>
          </div>
          <div class="hero-count" id="heroCount">بعد <b>${fmtRemaining(next.remaining)}</b></div>
        </div>
        <div id="railWrap">${railHtml(times, next, now)}</div>
        <button class="hero-link" data-nav="#/prayer">
          المواقيت كاملة واتجاه القبلة ${icon('next', 'chev')}
        </button>
      </section>`}

      <section class="section">
        <div class="section-head"><div class="section-label">اليوم</div></div>
        <div class="rows">
          <button class="row" data-nav="#/wird">
            <span class="row-icon">${icon('wird')}</span>
            <span class="row-main">
              <span class="row-title">الورد اليومي</span>
              <span class="row-meta">${wirdMeta}</span>
              <span class="mini-bar"><i style="width:${wirdPct}%"></i></span>
            </span>
            <span class="row-end">${icon('next', 'chev')}</span>
          </button>
          ${adhkarRow('sabah', 'أذكار الصباح', sabah)}
          ${adhkarRow('masaa', 'أذكار المساء', masaa)}
        </div>
      </section>

      <section class="section">
        <div class="section-head"><div class="section-label">متابعة القراءة</div></div>
        <button class="card read-card" data-nav="#/quran/${lastSurah.n}">
          <div class="read-card-top">
            <div>
              <div class="read-surah">سورة ${lastSurah.name}</div>
              <div class="read-meta">الآية ${toAr(state.quran.ayah)} · ${lastSurah.place}</div>
            </div>
            <span class="row-end">${icon('next', 'chev')}</span>
          </div>
          <div class="mini-bar"><i style="width:${readPct}%"></i></div>
        </button>
      </section>

      ${dailyCard()}

      <p class="footer-note">
        المواقيت بطريقة ${METHODS[state.settings.method]?.name || 'الهيئة المصرية العامة للمساحة'}${foreign ? ' · بتوقيت المكان المختار' : ''}
      </p>
      ${footerHtml()}
    </div>
  </div>`;

  const heroPrayer = root.querySelector('#heroPrayer');
  const heroTime = root.querySelector('#heroTime');
  const heroCount = root.querySelector('#heroCount');
  const railWrap = root.querySelector('#railWrap');
  let lastKey = next.key;

  const dialEnter = root.querySelector('#dialCard');
  if (dialEnter && dialEnter.classList.contains('is-enter')) {
    const dropEnter = (ev) => {
      if (ev.animationName !== 'dialCoreIn') return;
      dialEnter.classList.remove('is-enter');
      dialEnter.removeEventListener('animationend', dropEnter);
    };
    dialEnter.addEventListener('animationend', dropEnter);
  }

  function update() {
    const t = todayTimes();
    const n = nextPrayerNow();
    /* at is tomorrow's fajr + 1440 when the next prayer has rolled over, so
       at - remaining is the clock minute in both branches */
    const nm = n.at - n.remaining;
    const dialEl = root.querySelector('#dialCard');
    if (dialEl) {
      updateDial(dialEl, t, n, nm, fmtHijri(t.hijri) || fmtGregorian());
      return;
    }
    if (n.key !== lastKey || n.tomorrow) {
      lastKey = n.key;
      heroPrayer.textContent = PRAYER_AR[n.key];
      heroTime.textContent = fmtMinutes(n.at);
      railWrap.innerHTML = railHtml(t, n, nm);
    }
    heroCount.innerHTML = `بعد <b>${fmtRemaining(n.remaining)}</b>`;
    skyUpdate(root, t);
    // refresh the live rail fill without rebuilding the nodes
    const fill = railWrap.querySelector('.rail-fill');
    if (fill) fill.style.setProperty('--p', `${(railPos(t, nm) * 100).toFixed(2)}%`);
  }

  root.addEventListener('click', (e) => {
    if (e.target.closest('[data-act="location"]')) {
      e.stopPropagation();
      locationSheet();
    }
  });

  skyUpdate(root, times);
  hydrateDaily(root);

  return { update };
}
