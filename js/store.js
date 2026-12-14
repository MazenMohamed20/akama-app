/* App state: settings, location, today's times, and per-day progress.
   Everything is persisted to localStorage and rolls over at midnight. */

import { storage, dayKey, toAr, fmtMinutes } from './util.js';
import { computeTimes, toHijri, METHODS, PRAYERS, PRAYER_KEYS, nowInZone, offsetHoursFor } from './prayer.js';
import { ADHKAR } from '../data/adhkar.js';
import { CITIES } from '../data/cities.js';
import { fetchTimings, reverseGeocode } from './api.js';

/* The default place. It must be a real place the app can stand behind, never
   whatever the network guesses: Giza, Egypt. */
export const DEFAULT_CITY = { name: 'الجيزة، مصر', lat: 30.0131, lng: 31.2089 };

export const DEFAULT_SETTINGS = {
  theme: 'auto',      // auto | light | dark
  method: 'egypt',
  school: 'shafi',
  wirdSize: 4,
  quranSize: 26,
  cityMode: 'auto',   // auto | manual
  translation: '',       // QuranEnc translation key; '' = Arabic text only
  translationName: '',   // its Arabic title, so the settings row can name it
  hadithLang: 'ar',      // HadeethEnc language: ar | en
  hadithCat: '5',        // HadeethEnc category id the hadith screen opens on
};

export const state = {
  settings: { ...DEFAULT_SETTINGS },
  loc: { ...DEFAULT_CITY, source: 'default' },
  times: null,
  day: dayKey(),
  adhkar: { sabah: { idx: 0, count: 0, done: false }, masaa: { idx: 0, count: 0, done: false } },
  wird: { start: 1, idx: 0, done: false, day: dayKey() },
  tasbih: { dhikr: 0, count: 0, rounds: 0, target: 33 },
  quran: { surah: 1, ayah: 1 },
};

/* ---------- events ---------- */
const listeners = new Map();
export function on(evt, cb) {
  if (!listeners.has(evt)) listeners.set(evt, new Set());
  listeners.get(evt).add(cb);
  return () => listeners.get(evt)?.delete(cb);
}
export function emit(evt, data) {
  listeners.get(evt)?.forEach((cb) => { try { cb(data); } catch (e) { console.error(e); } });
}

/* ---------- persistence ---------- */
const KEYS = ['settings', 'loc', 'times', 'day', 'adhkar', 'wird', 'tasbih', 'quran'];

export function load() {
  for (const k of KEYS) {
    const v = storage.get(k, null);
    if (v && typeof v === 'object') {
      state[k] = Array.isArray(v) ? v : { ...(state[k] || {}), ...v };
    }
  }
  state.settings = { ...DEFAULT_SETTINGS, ...(state.settings || {}) };
  if (!state.loc || typeof state.loc.lat !== 'number') state.loc = { ...DEFAULT_CITY, source: 'default' };
  // an older build could save a coarse IP guess (a foreign city). Drop it.
  if (state.loc.source === 'ip') state.loc = { ...DEFAULT_CITY, source: 'default' };
  if (!METHODS[state.settings.method]) state.settings.method = 'egypt';
  rollDay(false);
}

export function save(key) {
  if (key) storage.set(key, state[key]);
  else KEYS.forEach((k) => storage.set(k, state[k]));
}

/* ---------- day rollover ---------- */
export function rollDay(notify = true) {
  const today = dayKey();
  if (state.day === today) return false;
  state.day = today;

  state.adhkar = { sabah: { idx: 0, count: 0, done: false }, masaa: { idx: 0, count: 0, done: false } };
  state.tasbih = { ...state.tasbih, count: 0, rounds: 0 };

  // advance the daily wird by one portion, wrapping at the end of the mushaf
  const size = state.settings.wirdSize;
  const nextStart = ((state.wird.start - 1 + size) % 604) + 1;
  state.wird = { start: nextStart, idx: 0, done: false, day: today };

  state.times = null;
  save();
  if (notify) emit('day', today);
  return true;
}

/* ---------- settings ---------- */
export function setSetting(key, value) {
  state.settings[key] = value;
  save('settings');
  if (key === 'method' || key === 'school') {
    state.times = null;
    save('times');
    refreshTimes();
  }
  if (key === 'wirdSize') {
    state.wird = { ...state.wird, idx: Math.min(state.wird.idx, value - 1), done: false };
    save('wird');
  }
  emit('settings', key);
}

/* ---------- location ---------- */
export function setLocation({ lat, lng, name, source = 'manual' }, silent = false) {
  state.loc = { lat, lng, name: name || state.loc?.name || 'موقعك', source };
  state.times = null;
  save('loc');
  save('times');
  if (!silent) emit('loc', state.loc);
  refreshTimes();
}

/* Nearest known city, so a fix with no network still gets a real name. */
function nearestCityName(lat, lng) {
  const R = 6371;
  let best = null;
  for (const c of CITIES) {
    const dLat = (c.lat - lat) * Math.PI / 180;
    const dLng = (c.lng - lng) * Math.PI / 180;
    const a = Math.sin(dLat / 2) ** 2 +
      Math.cos(lat * Math.PI / 180) * Math.cos(c.lat * Math.PI / 180) * Math.sin(dLng / 2) ** 2;
    const d = 2 * R * Math.asin(Math.sqrt(a));
    if (!best || d < best.d) best = { name: c.name, d };
  }
  return best && best.d <= 40 ? best.name : null;
}

export async function detectLocation() {
  const geo = () =>
    new Promise((resolve, reject) => {
      if (!navigator.geolocation) return reject(new Error('no geolocation'));
      navigator.geolocation.getCurrentPosition(
        (pos) => resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
        (err) => reject(err),
        { timeout: 9000, maximumAge: 300000, enableHighAccuracy: false },
      );
    });

  try {
    const { lat, lng } = await geo();
    const named = await Promise.race([
      reverseGeocode(lat, lng),
      new Promise((res) => setTimeout(() => res(''), 3000)),
    ]);
    const name = named || nearestCityName(lat, lng) || 'موقعك';
    setLocation({ lat, lng, name, source: 'gps' });
    return { ok: true, name };
  } catch (e) {
    /* Denied, unavailable or unresolvable: fall back to the default place,
       never to an IP guess that could be another continent. */
    setLocation({ ...DEFAULT_CITY, source: 'default' });
    return { ok: false, reason: e?.code === 1 ? 'denied' : 'unavailable', name: DEFAULT_CITY.name };
  }
}

/* ---------- times ---------- */
export function todayTimes() {
  const t = state.times;
  if (t && t.date === dayKey() && t.method === state.settings.method &&
      t.school === state.settings.school && t.place === state.loc.name) {
    return t;
  }
  return localTimes();
}

function localTimes() {
  const now = new Date();
  const m = computeTimes(now, state.loc.lat, state.loc.lng, state.settings.method, state.settings.school, state.times?.tz);
  return {
    date: dayKey(),
    minutes: { fajr: m.fajr, sunrise: m.sunrise, dhuhr: m.dhuhr, asr: m.asr, maghrib: m.maghrib, isha: m.isha },
    tz: state.times?.tz || null,
    hijri: state.times?.hijri || toHijri(now),
    source: 'local',
    method: state.settings.method,
    school: state.settings.school,
    place: state.loc.name,
  };
}

/** Immediate local times, then the API result if it arrives. */
export async function refreshTimes() {
  const local = localTimes();
  const isCurrent = !state.times || state.times.date !== dayKey() ||
    state.times.method !== state.settings.method || state.times.school !== state.settings.school ||
    state.times.place !== state.loc.name;
  if (isCurrent) {
    state.times = local;
    save('times');
    emit('times', state.times);
  }
  try {
    const methodId = METHODS[state.settings.method]?.id ?? 5;
    const r = await fetchTimings({
      lat: state.loc.lat, lng: state.loc.lng,
      methodId, school: state.settings.school,
    });
    state.times = {
      date: dayKey(),
      minutes: r.minutes,
      tz: r.tz,
      hijri: r.hijri || local.hijri,
      source: 'aladhan',
      method: state.settings.method,
      school: state.settings.school,
      place: state.loc.name,
    };
    save('times');
    emit('times', state.times);
    return state.times;
  } catch {
    state.times = local;
    save('times');
    emit('times', state.times);
    return state.times;
  }
}

/** Minutes now, in the timezone of the place the times belong to. */
export function nowMinutes() {
  const tz = state.times?.tz;
  if (!tz) {
    const d = new Date();
    return d.getHours() * 60 + d.getMinutes() + d.getSeconds() / 60;
  }
  return nowInZone(tz);
}

export function nextPrayerNow() {
  const t = todayTimes();
  const m = nowMinutes();
  for (const key of PRAYER_KEYS) {
    const at = t.minutes[key];
    if (typeof at === 'number' && at > m) return { key, at, remaining: at - m };
  }
  return { key: 'fajr', at: t.minutes.fajr + 1440, remaining: 1440 - m + t.minutes.fajr, tomorrow: true };
}

/** Is the place on a different clock than the device? */
export function foreignClock() {
  const tz = state.times?.tz;
  if (!tz) return false;
  const d = new Date();
  return Math.abs(offsetHoursFor(tz, d) - -d.getTimezoneOffset() / 60) > 0.01;
}

/* ---------- progress helpers ---------- */
export function adhkarState(kind) {
  return state.adhkar[kind] || { idx: 0, count: 0, done: false };
}

/* One source of truth for how an adhkar set is presented: which set belongs to
   the current part of the day, and whether it is untouched, under way or
   finished. The badge and the subtitle both come from here, so they can never
   contradict each other. */
/* One window calculation drives both the badge and the subtitle, so a row can
   never say "its time" and "not started" at once.
   Morning adhkar: Fajr -> Dhuhr. Evening adhkar: Asr -> Isha. */
export function adhkarStatus(kind, nowMin = nowMinutes()) {
  const st = adhkarState(kind);
  const t = todayTimes().minutes;
  const total = (ADHKAR[kind] || []).length || 1;
  const start = kind === 'sabah' ? t.fajr : t.asr;
  const end = kind === 'sabah' ? t.dhuhr : t.isha;
  const phase = nowMin < start ? 'before' : nowMin < end ? 'open' : 'closed';
  const done = st.done || st.idx >= total;
  const idx = Math.min(st.idx, total);

  if (done) {
    return { phase: 'done', window: phase, badge: 'تم', meta: 'اكتملت', done: true, idx, total, start, end };
  }
  const progress = idx > 0 ? `الذكر ${toAr(idx + 1)} من ${toAr(total)}` : '';
  const detail = phase === 'before' ? `تبدأ ${fmtMinutes(start)}`
    : phase === 'open' ? `حتى ${fmtMinutes(end)}`
      : 'انتهى وقتها';
  return {
    phase,
    window: phase,
    badge: phase === 'open' ? 'وقتها' : '',
    meta: progress ? `${progress} · ${detail}` : detail,
    done: false,
    idx,
    total,
    start,
    end,
  };
}

export function saveAdhkar(kind, value) {
  state.adhkar[kind] = value;
  save('adhkar');
}

export function wirdPages() {
  const size = state.settings.wirdSize;
  const start = state.wird.start;
  const pages = [];
  for (let i = 0; i < size; i += 1) pages.push(((start - 1 + i) % 604) + 1);
  return pages;
}

export function saveWird(value) {
  state.wird = { ...state.wird, ...value };
  save('wird');
}

export function saveTasbih(value) {
  state.tasbih = { ...state.tasbih, ...value };
  save('tasbih');
}

export function saveQuran(value) {
  state.quran = { ...state.quran, ...value };
  save('quran');
}

export function resetAllProgress() {
  state.adhkar = { sabah: { idx: 0, count: 0, done: false }, masaa: { idx: 0, count: 0, done: false } };
  state.tasbih = { ...state.tasbih, count: 0, rounds: 0 };
  state.wird = { ...state.wird, idx: 0, done: false };
  save();
  emit('progress', null);
}
