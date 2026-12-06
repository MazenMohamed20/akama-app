/* The sky.
   One body, drawn from the day's real prayer times: the sun rides an arc from
   sunrise to maghrib and sinks behind the horizon at Maghrib; the moon comes up
   at an hour that follows the Hijri day, so day 26 is a small-hours moon and
   day 14 rises at sunset; the stars come out between Maghrib and Isha.

   Nothing here runs on a frame loop. Every value is a plain function of the
   clock, written once when the minute changes, and CSS does the moving. With
   prefers-reduced-motion the same values land with no transition, so the body
   simply sits where it belongs. */

import { currentPeriod } from './prayer.js';

const HORIZON = 66;   // px from the top of the 84px band
const BAND = 84;

/* the sun's colour as it crosses the sky: pale gold at the horizon, white at
   noon, amber then deep red as it goes down again */
const SUN_STOPS = [
  [0.00, [255, 226, 172]],
  [0.10, [255, 246, 219]],
  [0.50, [255, 254, 248]],
  [0.70, [255, 226, 156]],
  [0.87, [250, 152, 78]],
  [1.00, [214, 62, 30]],
];
const RIM_STOPS = [
  [0.00, [232, 162, 88]],
  [0.50, [255, 236, 196]],
  [1.00, [150, 32, 14]],
];
const GLOW_STOPS = [
  [0.00, [255, 198, 128]],
  [0.50, [255, 247, 218]],
  [0.80, [255, 170, 96]],
  [1.00, [228, 92, 48]],
];
const WARM_STOPS = [
  [0.00, [255, 186, 116]],
  [0.50, [255, 236, 196]],
  [1.00, [236, 104, 56]],
];

function mix(stops, t) {
  const x = Math.max(0, Math.min(1, t));
  for (let i = 1; i < stops.length; i += 1) {
    const [t1, c1] = stops[i];
    if (x <= t1 || i === stops.length - 1) {
      const [t0, c0] = stops[i - 1];
      const k = t1 === t0 ? 0 : (x - t0) / (t1 - t0);
      const c = c0.map((v, j) => Math.round(v + (c1[j] - v) * k));
      return `rgb(${c[0]}, ${c[1]}, ${c[2]})`;
    }
  }
  return 'rgb(255, 255, 255)';
}

/* a deterministic star field: same sky every render, no Math.random */
const STARS = (() => {
  let s = 20261206;
  const rnd = () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648; };
  const out = [];
  for (let i = 0; i < 19; i += 1) {
    out.push([
      +(4 + rnd() * 92).toFixed(1),
      +(5 + rnd() * 48).toFixed(1),
      +(0.28 + rnd() * 0.5).toFixed(2),
      +(1 + rnd() * 0.9).toFixed(2),
    ]);
  }
  return out;
})();

/* The lit shape of the moon: a limb semicircle closed by the terminator, which
   projects as a half ellipse whose semi-axis is r·|1 − 2f|. Lit side is left
   for a waning moon, right for a waxing one. */
function moonPath(f, litRight) {
  const r = 9;
  const rx = Math.max(0.01, r * Math.abs(1 - 2 * f)).toFixed(2);
  const limb = litRight ? 1 : 0;
  const term = litRight ? (f < 0.5 ? 0 : 1) : (f < 0.5 ? 1 : 0);
  return `M0 ${-r}A${r} ${r} 0 0 ${limb} 0 ${r}A${rx} ${r} 0 0 ${term} 0 ${-r}Z`;
}

/* The sky turns ember before Maghrib, not after it, so the period that colours
   the card starts while the sun is still sinking. */
function skyPeriod(m, now) {
  const p = currentPeriod(m, now);
  const e = now.getHours() * 60 + now.getMinutes();
  if (p === 'afternoon' && e >= m.maghrib - 42) return 'sunset';
  return p;
}


/* the sky itself, as three stops: zenith, mid, horizon. The horizon is the
   lightest of the three, which is what gives the band depth instead of a
   flat wash of one colour. */
const SKY = {
  fajr:      ['#1A1D31', '#3B3A5A', '#8E7C8C'],
  morning:   ['#17342A', '#2E5741', '#9FAE8A'],
  noon:      ['#123B41', '#2A6A62', '#DAE4D2'],
  afternoon: ['#2A2A18', '#4E4527', '#D6AE72'],
  sunset:    ['#241210', '#5A2A1C', '#E28A4C'],
  night:     ['#070D1A', '#131F3A', '#2E3D58'],
};

const TRACK = `M8 ${HORIZON} Q50 ${HORIZON - 92} 92 ${HORIZON}`;

export function skyHtml(times) {
  const period = skyPeriod(times.minutes, new Date());
  const stars = STARS.map(([x, y, o, d]) =>
    `<i class="sky-star" style="left:${x}%;top:${y}px;width:${d}px;height:${d}px;--o:${o}"></i>`).join('');
  return `<div class="sky" aria-hidden="true">
      <div class="sky-layer is-on" data-period="${period}"></div>
      <div class="sky-layer"></div>
      <div class="sky-vig"></div>
      <div class="sky-grain"></div>
    </div>
    <div class="sky-band" aria-hidden="true" style="--star-f:0;--warm-o:0">
      <div class="sky-warm"></div>
      <svg class="sky-arc" viewBox="0 0 100 ${BAND}" preserveAspectRatio="none" fill="none" aria-hidden="true">
        <defs>
          <linearGradient id="skyTrail" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stop-color="#FFC98A" stop-opacity=".14"/>
            <stop offset=".55" stop-color="#FFD79B" stop-opacity=".36"/>
            <stop offset="1" stop-color="#FFF0CE" stop-opacity=".70"/>
          </linearGradient>
        </defs>
        <path class="sky-track" d="${TRACK}" pathLength="100" stroke="currentColor" stroke-width="1" vector-effect="non-scaling-stroke"/>
        <path class="sky-trail" d="${TRACK}" pathLength="100" stroke="url(#skyTrail)" stroke-width="1.4" stroke-linecap="round" vector-effect="non-scaling-stroke" style="stroke-dasharray:0 100"/>
      </svg>
      <div class="sky-stars">${stars}</div>
      <svg class="sky-moon" viewBox="-11 -11 22 22" aria-hidden="true"><path class="sky-moon-lit"/></svg>
      <svg class="sky-sun" viewBox="-70 -70 140 140" aria-hidden="true">
        <defs>
          <radialGradient id="skyCorona">
            <stop offset=".30" stop-color="var(--sun-core)" stop-opacity=".42"/>
            <stop offset=".62" stop-color="var(--sun-rim)" stop-opacity=".16"/>
            <stop offset="1" stop-color="var(--sun-rim)" stop-opacity="0"/>
          </radialGradient>
          <radialGradient id="skyDisc" cx="42%" cy="38%">
            <stop offset="0" stop-color="var(--sun-core)"/>
            <stop offset=".58" stop-color="var(--sun-core)"/>
            <stop offset=".94" stop-color="var(--sun-rim)"/>
            <stop offset="1" stop-color="var(--sun-rim)" stop-opacity=".85"/>
          </radialGradient>
        </defs>
        <circle class="sky-corona" r="30" fill="url(#skyCorona)"/>
        <circle class="sky-disc" r="6.5" fill="url(#skyDisc)"/>
      </svg>
      <div class="sky-ground"></div>
      <div class="sky-glow"></div>
    </div>`;
}

export function skyUpdate(root, times) {
  const band = root.querySelector('.sky-band');
  if (!band) return;
  const m = times.minutes;
  const now = new Date();
  const e = now.getHours() * 60 + now.getMinutes();
  const F = m.fajr;
  const S = m.sunrise;
  const M = m.maghrib;
  const period = skyPeriod(m, now);

  /* --- the sun: an arc from sunrise to maghrib, and below the line either side */
  let p = 0;
  let sy;
  let glowOp;
  if (e < S) {
    sy = HORIZON + Math.min(26, (S - e) * 0.7);
    glowOp = Math.max(0, 1 - (S - e) / 55) * 0.42;
  } else if (e > M) {
    p = 1;
    sy = HORIZON + Math.min(28, (e - M) * 0.8);
    glowOp = Math.max(0, 1 - (e - M) / 50) * 0.46;
  } else {
    p = (e - S) / Math.max(1, M - S);
    sy = HORIZON - 184 * p * (1 - p);
    glowOp = 0.26 + 0.34 * Math.pow(Math.abs(p - 0.5) * 2, 3);
  }
  const sx = 8 + 84 * p;

  /* how low the sun is: 0 at noon, 1 at the horizon. Everything about the light
     comes from this one number */
  const alt = Math.max(0, Math.min(1, (HORIZON - sy) / 46));
  const low = 1 - alt;

  /* --- the moon: its hour comes from its age, not from the clock */
  const day0 = (times.hijri && times.hijri.day) || 1;
  const age = ((day0 - 1) % 29.53 + 29.53) % 29.53;
  const moonRise = (S + age * 50) % 1440;
  /* a new moon is above the horizon about 11 hours, a full one about 13 */
  const ph0 = (((day0 - 1) % 29.53) + 29.53) % 29.53 / 29.53;
  const f0 = (1 - Math.cos(2 * Math.PI * ph0)) / 2;
  const moonUp = 11 * 60 + 120 * f0;
  const rel = ((e - moonRise) % 1440 + 1440) % 1440;
  const visible = rel < moonUp;
  const q = visible ? rel / moonUp : 0;
  const mx = 8 + 84 * q;
  const my = HORIZON - 128 * q * (1 - q);
  const daylight = e > S && e < M ? 0.12 : 1;
  const moonOp = visible ? Math.min(1, Math.min(rel, moonUp - rel) / 40) * daylight : 0;

  /* --- the stars: out between maghrib and isha, gone by sunrise */
  let starF = 0;
  if (e > M) starF = Math.min(1, (e - M) / 45);
  else if (e < S) starF = Math.min(1, (S - e) / 45);

  /* --- the crescent */
  const ph = (((day0 - 1) % 29.53) + 29.53) % 29.53 / 29.53;
  const f = Math.max(0.05, (1 - Math.cos(2 * Math.PI * ph)) / 2);
  const litRight = ph < 0.5;

  const sig = [period, sx.toFixed(2), sy.toFixed(1), glowOp.toFixed(3), (e > M ? Math.max(0.16, 1 - (e - M) / 45) : 1).toFixed(3),
    mx.toFixed(2), my.toFixed(1), moonOp.toFixed(3), starF.toFixed(3),
    f.toFixed(3), p.toFixed(4)].join('|');
  if (band.dataset.sig === sig) return;
  band.dataset.sig = sig;

  const arc = band.querySelector('.sky-arc');
  const W = Math.round(band.clientWidth || 320);
  if (arc && arc.dataset.w !== String(W)) {
    const d = `M${(W * 0.08).toFixed(1)} ${HORIZON} Q${(W * 0.5).toFixed(1)} ${HORIZON - 92} ${(W * 0.92).toFixed(1)} ${HORIZON}`;
    arc.setAttribute('viewBox', `0 0 ${W} ${BAND}`);
    arc.querySelectorAll('.sky-track, .sky-trail').forEach((el) => el.setAttribute('d', d));
    arc.dataset.w = String(W);
    band.dataset.sig = '';
    return skyUpdate(root, times);
  }

  const sun = band.querySelector('.sky-sun');
  const glow = band.querySelector('.sky-glow');
  const moon = band.querySelector('.sky-moon');
  const trail = band.querySelector('.sky-trail');

  if (sun) {
    sun.style.left = `${sx}%`;
    sun.style.top = `${sy}px`;
    sun.style.setProperty('--sun-core', mix(SUN_STOPS, p));
    sun.style.setProperty('--sun-rim', mix(RIM_STOPS, p));
    const disc = sun.querySelector('.sky-disc');
    if (disc) disc.setAttribute('r', (6 + 2.6 * low).toFixed(2));
    const corona = sun.querySelector('.sky-corona');
    if (corona) {
      corona.style.opacity = (0.55 + 0.45 * low).toFixed(3);
      corona.style.transform = `scale(${(1 + 0.5 * low).toFixed(3)}, ${(1 - 0.18 * low).toFixed(3)})`;
    }
  }
  if (glow) {
    glow.style.left = `${sx}%`;
    glow.style.top = `${sy}px`;
    glow.style.opacity = String(glowOp);
    glow.style.setProperty('--glow', mix(GLOW_STOPS, p));
    glow.style.setProperty('--flat-x', (1 + 0.70 * low).toFixed(3));
    glow.style.setProperty('--flat-y', (1 - 0.3 * low).toFixed(3));
  }
  if (moon) {
    moon.style.left = `${mx}%`;
    moon.style.top = `${my}px`;
    moon.style.opacity = String(moonOp);
    const lit = moon.querySelector('.sky-moon-lit');
    if (lit) lit.setAttribute('d', moonPath(f, litRight));
  }
  if (trail) {
    const len = trail.getTotalLength() || 1;
    trail.style.strokeDasharray = `${(p * len).toFixed(2)} ${len.toFixed(2)}`;
    /* after Maghrib the day's road settles back to a whisper */
    trail.style.opacity = e > M ? Math.max(0.16, 1 - (e - M) / 45).toFixed(3) : '1';
  }

  const sk = SKY[period] || SKY.night;
  band.style.setProperty('--sky-z', sk[0]);
  band.style.setProperty('--sky-m', sk[1]);
  band.style.setProperty('--sky-h', sk[2]);
  band.style.setProperty('--star-f', starF.toFixed(3));
  band.style.setProperty('--warm-o', (Math.pow(low, 1.8) * 0.42).toFixed(3));
  band.style.setProperty('--warm', mix(WARM_STOPS, p));

  /* the sky itself crossfades when the prayer period turns over */
  const sky = root.querySelector('.sky');
  if (sky && sky.dataset.period !== period) {
    const layers = sky.querySelectorAll('.sky-layer');
    const on = sky.querySelector('.sky-layer.is-on') || layers[0];
    const off = on === layers[0] ? layers[1] : layers[0];
    off.setAttribute('data-period', period);
    void off.offsetWidth;
    off.classList.add('is-on');
    on.classList.remove('is-on');
    sky.dataset.period = period;
  }
  if (sky && !sky.dataset.period) sky.dataset.period = period;
}
