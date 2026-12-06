/* Prayer times screen — the full day, the calculation behind it, and the qibla. */

import { state, todayTimes, nextPrayerNow, foreignClock } from '../store.js';
import { PRAYERS, PRAYER_AR, METHODS, qiblaBearing } from '../prayer.js';
import { fmtMinutes, toAr, fmtRemaining, fmtHijri, fmtGregorian, icon } from '../util.js';
import { topbar, locationSheet, methodSheet, schoolSheet } from '../ui.js';

const NOTES = {
  fajr: 'بداية وقت الفجر',
  sunrise: 'نهاية وقت الفجر',
  dhuhr: 'الزوال',
  asr: 'ظلُّ الشيءِ مثله',
  maghrib: 'غروب الشمس',
  isha: 'مغيب الشفق الأحمر',
};


/* ---------- the qibla compass ----------
   The bearing is maths: the great-circle initial bearing from the user's
   coordinates to the Kaaba, from qiblaBearing(). The needle needs the phone's
   own heading, which is a sensor, not maths, and sensors lie: a phone with no
   magnetometer, a browser that wants permission first, and a magnetometer near
   metal are all normal states, so each has its own message instead of a needle
   that pretends. */
let compassStop = null;

function wireQibla(root, bearing) {
  if (compassStop) { compassStop(); compassStop = null; }

  const dial = root.querySelector('#qiblaDial');
  const needle = root.querySelector('#qiblaNeedle');
  const rose = root.querySelector('#qiblaRose');
  const stateEl = root.querySelector('#qiblaState');
  const startBtn = root.querySelector('#qiblaStart');
  if (!dial || !needle || !stateEl) return;

  const say = (kind, text) => { stateEl.dataset.kind = kind; stateEl.textContent = text; };

  if (typeof window.DeviceOrientationEvent === 'undefined') {
    say('off', 'جهازك مش بيبعت قراية بوصلة للمتصفح. الدرجة اللي فوق محسوبة من موقعك، وجّه أعلى الشاشة ناحية الشمال.');
    return;
  }

  let target = null;      // the phone's heading in the degrees the device reports
  let shown = null;       // what the needle is drawn at, smoothed
  let raf = 0;
  let gotEvent = false;
  let north = null;       // 'absolute' | 'ios' | 'relative' — what the heading is measured from
  let alive = true;

  /* What each supported event is measured from:
     webkitCompassHeading — iOS, clockwise degrees from magnetic north.
     deviceorientationabsolute (alpha) — clockwise from the platform's absolute
       reference, which on the browsers we can test is the magnetic north the
       magnetometer reads, not true north.
     plain deviceorientation (relative alpha) — a starting point the device
       picked, with no fixed relation to north. It can drive motion, but it
       cannot say where the qibla is, so it never gets a needle. */
  const relativeOnly = () => {
    if (north === 'absolute' || north === 'ios') return;
    north = 'relative';
    target = null;
    shown = null;
    dial.dataset.north = 'unknown';
    say('relative', `الموبايل بيبعت اتجاه نسبي بس، مش مطلق، فمفيش شمال نعتمد عليه ومش بنعرض سهم. درجة القبلة ${toAr(Math.round(bearing))}° من الشمال الحقيقي، اقيسها ببوصلة الجهاز.`);
  };

  const draw = () => {
    if (!alive) return;
    if (target !== null && north !== 'relative') {
      if (shown === null) shown = target;
      let d = ((target - shown + 540) % 360) - 180;   // shortest way round
      shown = (shown + d * 0.28 + 360) % 360;
      dial.style.setProperty('--h', `${(-shown).toFixed(2)}deg`);
      needle.style.setProperty('--n', `${(bearing - shown).toFixed(2)}deg`);
    }
    raf = requestAnimationFrame(draw);
  };
  raf = requestAnimationFrame(draw);

  const onOrient = (e) => {
    let h = null;
    let kind = null;

    if (typeof e.webkitCompassHeading === 'number' && !Number.isNaN(e.webkitCompassHeading)) {
      h = e.webkitCompassHeading;                        // iOS: already clockwise from north
      kind = 'ios';
    } else if (typeof e.alpha === 'number' && e.absolute === true) {
      h = (360 - e.alpha) % 360;                         // absolute orientation
      kind = 'absolute';
    } else if (typeof e.alpha === 'number') {
      gotEvent = true;
      relativeOnly();                                    // every relative event, not just the first
      return;
    }
    if (h === null) return;

    gotEvent = true;
    north = kind;
    target = h;
    dial.dataset.north = 'known';

    if (kind === 'ios') {
      const acc = e.webkitCompassAccuracy;
      if (typeof acc === 'number' && (acc < 0 || acc > 15)) {
        say('calibrate', 'قراية البوصلة ضعيفة. حرّك الموبايل في الهوا على شكل ٨ بعيد عن أي حديد أو مغناطيس.');
        return;
      }
    }
    say('live', 'البوصلة شغالة. لُف حول نفسك لحد ما السهم يبقى لفوق.');
  };

  const listen = () => {
    if (startBtn) startBtn.hidden = true;
    window.addEventListener('deviceorientationabsolute', onOrient, true);
    window.addEventListener('deviceorientation', onOrient, true);
    say('wait', 'بنستنى قراية من البوصلة…');
    setTimeout(() => {
      if (!alive || gotEvent) return;
      say('off', 'مفيش قراية بوصلة وصلت من الجهاز. الدرجة فوق محسوبة من موقعك، وجّه أعلى الشاشة ناحية الشمال.');
    }, 2500);
  };

  const ask = () => {
    const D = window.DeviceOrientationEvent;
    if (typeof D.requestPermission === 'function') {
      say('wait', 'المتصفح محتاج إذنك للبوصلة.');
      startBtn.hidden = false;
      startBtn.addEventListener('click', async () => {
        try {
          const res = await D.requestPermission();
          if (res === 'granted') { startBtn.hidden = true; listen(); }
          else say('off', 'من غير إذن البوصلة مش هتشتغل. تقدر تسمح بيها من إعدادات المتصفح.');
        } catch {
          say('off', 'المتصفح رفض طلب البوصلة.');
        }
      }, { once: true });
      return;
    }
    listen();
  };

  ask();

  compassStop = () => {
    alive = false;
    if (raf) cancelAnimationFrame(raf);
    window.removeEventListener('deviceorientationabsolute', onOrient, true);
    window.removeEventListener('deviceorientation', onOrient, true);
  };
}

export function render(root) {
  const times = todayTimes();
  const next = nextPrayerNow();
  const nowMin = next.at - next.remaining;
  const foreign = foreignClock();
  const bearing = qiblaBearing(state.loc.lat, state.loc.lng);
  const method = METHODS[state.settings.method];

  const rows = PRAYERS.map((key) => {
    const at = times.minutes[key];
    const isNext = key === next.key && !next.tomorrow;
    const isPast = at < nowMin && !isNext;
    const h = Math.floor(at / 60) % 12 || 12;
    const m = at % 60;
    const mer = at >= 720 ? 'م' : 'ص';
    return `<div class="time-row ${isNext ? 'is-next' : ''} ${isPast ? 'is-past' : ''}">
      ${isNext ? '<span class="time-dot"></span>' : ''}
      <div class="time-main">
        <div class="time-name">${PRAYER_AR[key]}</div>
        <div class="time-note">${isNext ? `بعد ${fmtRemaining(next.remaining)}` : NOTES[key]}</div>
      </div>
      <div class="time-val">${toAr(h)}:${toAr(String(m).padStart(2, '0'))} <small>${mer}</small></div>
    </div>`;
  }).join('');

  root.innerHTML = `
  <div class="screen prayer">
    ${topbar({ title: 'مواقيت الصلاة', sub: '', back: true })}
    <div class="screen-body">
      <section class="hero hero--compact">
        <div class="hero-top">
          <button class="loc-chip" data-act="location">${icon('pin')}<span>${times.place}</span></button>
          <div class="hero-date">${fmtHijri(times.hijri) || fmtGregorian()}</div>
        </div>
        <div class="hero-body">
          <div class="hero-eyebrow">الصلاة القادمة</div>
          <div class="hero-line">
            <div class="hero-prayer">${PRAYER_AR[next.key]}</div>
            <div class="hero-time">${fmtMinutes(next.at)}</div>
          </div>
          <div class="hero-count">بعد <b>${fmtRemaining(next.remaining)}</b>${foreign ? ' · بتوقيت المكان المختار' : ''}</div>
        </div>
      </section>

      <section class="rows">
        <div class="times-list">${rows}</div>
      </section>

      <section class="card qibla">
        <div class="qibla-dial" id="qiblaDial" style="--h:0deg;--q:${bearing.toFixed(1)}deg">
          <div class="qibla-rose" id="qiblaRose" aria-hidden="true">
            <span class="qibla-card qibla-card--n">الشمال</span>
            <span class="qibla-card qibla-card--e">الشرق</span>
            <span class="qibla-card qibla-card--s">الجنوب</span>
            <span class="qibla-card qibla-card--w">الغرب</span>
          </div>
          <div class="qibla-needle" id="qiblaNeedle" aria-hidden="true"></div>
          <div class="qibla-hub" aria-hidden="true"></div>
        </div>
        <div class="qibla-text">
          <div class="card-title">اتجاه القبلة</div>
          <div class="qibla-deg">${toAr(Math.round(bearing))}° <small>من الشمال الحقيقي</small></div>
          <p class="qibla-state" id="qiblaState" data-kind="wait">جاري تشغيل البوصلة…</p>
          <p class="qibla-note">الدرجة فوق محسوبة من الشمال الحقيقي. السهم بيتبع الشمال المغناطيسي اللي بيقراه الموبايل، وإحنا مش بنصحّح فرق الانحراف المغناطيسي لأنه بيختلف من مكان لمكان، فالسهم ممكن يفرق درجات قليلة عن الاتجاه المضبوط.</p>
          <button class="btn btn--ghost btn--sm" id="qiblaStart" hidden>شغّل البوصلة</button>
        </div>
      </section>

      <section class="rows">
        <button class="row" data-act="location">
          <span class="row-icon">${icon('pin')}</span>
          <span class="row-main"><span class="row-title">الموقع</span><span class="row-meta">${times.place} · ${state.loc.lat.toFixed(2)}° , ${state.loc.lng.toFixed(2)}°</span></span>
          <span class="row-end">تغيير${icon('next', 'chev')}</span>
        </button>
        <button class="row" data-act="method">
          <span class="row-icon">${icon('compass')}</span>
          <span class="row-main"><span class="row-title">طريقة الحساب</span><span class="row-meta">${method?.name || ''}</span></span>
          <span class="row-end">${icon('next', 'chev')}</span>
        </button>
        <button class="row" data-act="school">
          <span class="row-icon">${icon('info')}</span>
          <span class="row-main"><span class="row-title">مذهب العصر</span><span class="row-meta">${state.settings.school === 'hanafi' ? 'الحنفي — ظل المثلين' : 'الجمهور — ظل المثل'}</span></span>
          <span class="row-end">${icon('next', 'chev')}</span>
        </button>
      </section>

      <p class="footer-note">
        ${times.source === 'aladhan' ? 'المواقيت من خدمة Aladhan' : 'المواقيت محسوبة فلكيًا على الجهاز لعدم توفر الاتصال'}${times.tz ? ` · المنطقة الزمنية ${times.tz}` : ''}
      </p>
    </div>
  </div>`;

  wireQibla(root, bearing);

  root.addEventListener('click', (e) => {
    if (e.target.closest('[data-act="location"]')) locationSheet();
    else if (e.target.closest('[data-act="method"]')) methodSheet();
    else if (e.target.closest('[data-act="school"]')) schoolSheet();
  });

  return {
    update() {
      // the countdown line is the only live text here
      const t = todayTimes();
      const n = nextPrayerNow();
      const el = root.querySelector('.hero-count');
      if (el) el.innerHTML = `بعد <b>${fmtRemaining(n.remaining)}</b>${foreign ? ' · بتوقيت المكان المختار' : ''}`;
      const nameEl = root.querySelector('.hero-prayer');
      const timeEl = root.querySelector('.hero-time');
      if (nameEl && nameEl.textContent !== PRAYER_AR[n.key]) {
        nameEl.textContent = PRAYER_AR[n.key];
        if (timeEl) timeEl.textContent = fmtMinutes(n.at);
        const nm = n.at - n.remaining;
        root.querySelectorAll('.time-row').forEach((row, i) => {
          const key = PRAYERS[i];
          const at = t.minutes[key];
          row.classList.toggle('is-next', key === n.key && !n.tomorrow);
          row.classList.toggle('is-past', at < nm && !(key === n.key && !n.tomorrow));
          const note = row.querySelector('.time-note');
          if (note) note.textContent = key === n.key && !n.tomorrow ? `بعد ${fmtRemaining(n.remaining)}` : NOTES[key];
        });
      }
    },
  };
}
