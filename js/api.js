/* Network layer. Every fact this app shows about prayer times, dates and Quran
   text comes from here or from the offline engine in prayer.js.
   Sources:
     - Aladhan (api.aladhan.com)  prayer times + Hijri date
     - AlQuran Cloud (api.alquran.cloud)  Uthmani Quran text, by surah and by mushaf page
     - Quran.com (api.quran.com)  fallback text source
     - Nominatim (nominatim.openstreetmap.org)  place names
   Location is the device's own fix or a place the user picks. There is no IP
   lookup: a coarse IP guess can be another country, and a prayer app must not
   silently show foreign times. */

import { storage, normalizeAr } from './util.js';

const TIMEOUT = 9000;

export async function fetchJSON(url, ms = TIMEOUT) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ms);
  try {
    const res = await fetch(url, { signal: ctrl.signal, headers: { Accept: 'application/json' } });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

const hhmm = (s) => {
  const m = /^(\d{1,2}):(\d{2})/.exec(String(s || ''));
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
};

/* ---------- prayer times ---------- */

/** @returns {Promise<{minutes:object, tz:string, hijri:object, source:string}>} */
export async function fetchTimings({ lat, lng, methodId, school, date = new Date() }) {
  const dd = date.getDate(), mm = date.getMonth() + 1, yy = date.getFullYear();
  const url = `https://api.aladhan.com/v1/timings/${dd}-${mm}-${yy}?latitude=${lat.toFixed(4)}` +
    `&longitude=${lng.toFixed(4)}&method=${methodId}&school=${school === 'hanafi' ? 1 : 0}`;
  const j = await fetchJSON(url);
  if (!j || j.code !== 200 || !j.data || !j.data.timings) throw new Error('bad timings response');
  const t = j.data.timings;
  const minutes = {
    fajr: hhmm(t.Fajr),
    sunrise: hhmm(t.Sunrise),
    dhuhr: hhmm(t.Dhuhr),
    asr: hhmm(t.Asr),
    maghrib: hhmm(t.Maghrib),
    isha: hhmm(t.Isha),
  };
  if (Object.values(minutes).some((v) => v === null)) throw new Error('incomplete timings');
  const h = j.data.date?.hijri;
  return {
    minutes,
    tz: j.data.meta?.timezone || null,
    hijri: h ? { day: Number(h.day), month: Number(h.month?.number), year: Number(h.year) } : null,
    source: 'aladhan',
  };
}

/* ---------- Quran ---------- */

const BSM = 'بسم الله الرحمن الرحيم';
const cache = new Map();

function stripBasmala(text) {
  const parts = String(text).trim().split(/\s+/);
  if (parts.length > 4) {
    const head = parts.slice(0, 4).map(normalizeAr).join(' ');
    if (head === BSM) return parts.slice(4).join(' ');
  }
  return String(text).trim();
}

function qGet(key) {
  if (cache.has(key)) return cache.get(key);
  const v = storage.get(key, null);
  if (v) cache.set(key, v);
  return v;
}

function qSet(key, value) {
  cache.set(key, value);
  try {
    storage.set(key, value);
  } catch {
    // storage full: drop the text cache, it can always be fetched again
    for (const k of Object.keys(localStorage)) {
      if (k.includes('.q.s.') || k.includes('.q.p.')) localStorage.removeItem(k);
    }
  }
}

/** One surah: { n, name, ayahs:[{num,text,page,juz,sajda}] } */
export async function fetchSurah(n) {
  const key = `q.s.${n}`;
  const hit = qGet(key);
  if (hit) return hit;

  try {
    const j = await fetchJSON(`https://api.alquran.cloud/v1/surah/${n}/ar.uthmani`);
    if (j?.code === 200 && j.data?.ayahs?.length) {
      const ayahs = j.data.ayahs.map((a) => ({
        num: a.numberInSurah,
        text: a.numberInSurah === 1 && n !== 1 && n !== 9 ? stripBasmala(a.text) : String(a.text).trim(),
        page: a.page,
        juz: a.juz,
        sajda: !!a.sajda,
      }));
      const out = { n, name: j.data.name, ayahs, source: 'alquran.cloud' };
      qSet(key, out);
      return out;
    }
  } catch { /* try the fallback below */ }

  const j2 = await fetchJSON(`https://api.quran.com/api/v4/quran/verses/uthmani?chapter_number=${n}`);
  if (!j2?.verses?.length) throw new Error('no text');
  const ayahs = j2.verses.map((v) => {
    const num = Number(v.verse_key.split(':')[1]);
    return {
      num,
      text: num === 1 && n !== 1 && n !== 9 ? stripBasmala(v.text_uthmani) : String(v.text_uthmani).trim(),
      page: null,
      juz: null,
      sajda: false,
    };
  });
  const out = { n, name: null, ayahs, source: 'quran.com' };
  qSet(key, out);
  return out;
}

/** One mushaf page: { n, ayahs:[{surah,surahName,num,text,juz}] } */
export async function fetchPage(n) {
  const key = `q.p.${n}`;
  const hit = qGet(key);
  if (hit) return hit;
  const j = await fetchJSON(`https://api.alquran.cloud/v1/page/${n}/ar.uthmani`);
  if (!j?.data?.ayahs?.length) throw new Error('no page');
  const ayahs = j.data.ayahs.map((a) => ({
    surah: a.surah.number,
    surahName: (a.surah.name || '').replace(/^سُورَةُ\s*/, ''),
    num: a.numberInSurah,
    text: a.numberInSurah === 1 && a.surah.number !== 1 && a.surah.number !== 9
      ? stripBasmala(a.text)
      : String(a.text).trim(),
    juz: a.juz,
    first: a.numberInSurah === 1,
  }));
  const out = { n, ayahs, source: 'alquran.cloud' };
  qSet(key, out);
  return out;
}

/* ---------- places ---------- */

export async function reverseGeocode(lat, lng) {
  try {
    const j = await fetchJSON(
      `https://nominatim.openstreetmap.org/reverse?lat=${lat}&lng=${lng}&format=json&accept-language=ar&zoom=10`,
      7000,
    );
    const a = j?.address || {};
    const city = a.city || a.town || a.village || a.municipality || a.county || a.state_district || a.state;
    const sub = a.suburb || a.neighbourhood || a.city_district;
    if (city && sub && sub !== city) return `${sub}، ${city}`;
    if (city) return city;
    return j?.display_name?.split(',').slice(0, 2).join('، ') || '';
  } catch {
    return '';
  }
}

