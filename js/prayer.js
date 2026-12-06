/* Prayer times.
   Primary source is the Aladhan API (see api.js). This module is the offline
   engine: standard solar position equations (NOAA / PrayTimes) so the app keeps
   working with no network, plus the calculation methods the API offers so the
   two agree. Also Hijri conversion and the qibla bearing. */

const DEG = Math.PI / 180;
const dsin = (d) => Math.sin(d * DEG);
const dcos = (d) => Math.cos(d * DEG);
const dtan = (d) => Math.tan(d * DEG);
const darcsin = (x) => Math.asin(x) / DEG;
const darccos = (x) => Math.acos(x) / DEG;
const darctan2 = (y, x) => Math.atan2(y, x) / DEG;
const darccot = (x) => Math.atan(1 / x) / DEG;
const fixHour = (h) => { h -= 24 * Math.floor(h / 24); return h < 0 ? h + 24 : h; };
const fixAngle = (a) => { a -= 360 * Math.floor(a / 360); return a < 0 ? a + 360 : a; };

export const PRAYERS = ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'];
/** The five prayers. Sunrise is the end of Fajr, a boundary marker, never a
    prayer, so it can never be the "next prayer". */
export const PRAYER_KEYS = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];
export const PRAYER_AR = { fajr: 'الفجر', sunrise: 'الشروق', dhuhr: 'الظهر', asr: 'العصر', maghrib: 'المغرب', isha: 'العشاء' };

/* Calculation methods. `id` is the Aladhan method number, `fajr`/`isha` are
   the twilight angles in degrees; `ishaInterval` is used when the method
   defines Isha as a fixed number of minutes after Maghrib instead. */
export const METHODS = {
  egypt:    { id: 5,  name: 'الهيئة المصرية العامة للمساحة', short: 'مصر', fajr: 19.5, isha: 17.5 },
  mwl:      { id: 3,  name: 'رابطة العالم الإسلامي', short: 'رابطة العالم', fajr: 18, isha: 17 },
  umm:      { id: 4,  name: 'أم القرى — مكة المكرمة', short: 'أم القرى', fajr: 18.5, isha: 0, ishaInterval: 90 },
  karachi:  { id: 1,  name: 'جامعة العلوم الإسلامية — كراتشي', short: 'كراتشي', fajr: 18, isha: 18 },
  isna:     { id: 2,  name: 'الجمعية الإسلامية لأمريكا الشمالية', short: 'أمريكا الشمالية', fajr: 15, isha: 15 },
  dubai:    { id: 16, name: 'دائرة الشؤون الإسلامية — دبي', short: 'دبي', fajr: 18.2, isha: 18.2 },
  kuwait:   { id: 9,  name: 'وزارة الأوقاف — الكويت', short: 'الكويت', fajr: 18, isha: 17.5 },
  qatar:    { id: 10, name: 'مؤسسة قطر الخيرية', short: 'قطر', fajr: 18, isha: 0, ishaInterval: 90 },
  turkey:   { id: 13, name: 'رئاسة الشؤون الدينية — تركيا', short: 'تركيا', fajr: 18, isha: 17 },
  jordan:   { id: 23, name: 'وزارة الأوقاف — الأردن', short: 'الأردن', fajr: 18, isha: 18 },
};

function julian(y, m, d) {
  if (m <= 2) { y -= 1; m += 12; }
  const A = Math.floor(y / 100);
  const B = 2 - A + Math.floor(A / 4);
  return Math.floor(365.25 * (y + 4716)) + Math.floor(30.6001 * (m + 1)) + d + B - 1524.5;
}

function sunPosition(jd) {
  const D = jd - 2451545.0;
  const g = fixAngle(357.529 + 0.98560028 * D);
  const q = fixAngle(280.459 + 0.98564736 * D);
  const L = fixAngle(q + 1.915 * dsin(g) + 0.020 * dsin(2 * g));
  const e = 23.439 - 0.00000036 * D;
  const RA = darctan2(dcos(e) * dsin(L), dcos(L)) / 15;
  const eqt = q / 15 - fixHour(RA);
  const decl = darcsin(dsin(e) * dsin(L));
  return { decl, eqt };
}

const midDay = (jd, t) => fixHour(12 - sunPosition(jd + t).eqt);

function sunAngleTime(jd, t, angle, lat, dir) {
  const decl = sunPosition(jd + t).decl;
  const noon = midDay(jd, t);
  const cosH = (-dsin(angle) - dsin(decl) * dsin(lat)) / (dcos(decl) * dcos(lat));
  if (cosH > 1 || cosH < -1) return NaN;
  const H = darccos(cosH) / 15;
  return noon + (dir === 'ccw' ? -H : H);
}

function asrTime(jd, t, factor, lat) {
  const decl = sunPosition(jd + t).decl;
  const angle = -darccot(factor + dtan(Math.abs(lat - decl)));
  return sunAngleTime(jd, t, angle, lat, 'cw');
}

/**
 * Local prayer times for a date and place, in minutes after local midnight.
 * @param {Date} date
 * @param {number} lat @param {number} lng
 * @param {string} methodKey key of METHODS
 * @param {'shafi'|'hanafi'} school Asr shadow factor 1 or 2
 */
/** UTC offset in hours for an IANA zone at a given instant (handles DST). */
export function offsetHoursFor(tz, date = new Date()) {
  if (!tz) return -date.getTimezoneOffset() / 60;
  try {
    const dtf = new Intl.DateTimeFormat('en-US', {
      timeZone: tz, hour12: false,
      year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit',
    });
    const p = Object.fromEntries(dtf.formatToParts(date).map((x) => [x.type, x.value]));
    const asUTC = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour % 24, +p.minute, +p.second);
    return Math.round(((asUTC - date.getTime()) / 3600000) * 60) / 60;
  } catch {
    return -date.getTimezoneOffset() / 60;
  }
}

/** Current wall-clock minutes in a zone. */
export function nowInZone(tz, date = new Date()) {
  if (!tz) return date.getHours() * 60 + date.getMinutes() + date.getSeconds() / 60;
  const off = offsetHoursFor(tz, date);
  const deviceOff = -date.getTimezoneOffset() / 60;
  const m = date.getHours() * 60 + date.getMinutes() + date.getSeconds() / 60;
  return ((m + (off - deviceOff) * 60) % 1440 + 1440) % 1440;
}

export function computeTimes(date, lat, lng, methodKey = 'egypt', school = 'shafi', tz) {
  const method = METHODS[methodKey] || METHODS.egypt;
  const y = date.getFullYear();
  const mo = date.getMonth() + 1;
  const d = date.getDate();
  const tzH = tz ? offsetHoursFor(tz, new Date(y, mo - 1, d, 12, 0, 0)) : -new Date(y, mo - 1, d, 12, 0, 0).getTimezoneOffset() / 60;
  const jd = julian(y, mo, d) - lng / (15 * 24);
  const asrFactor = school === 'hanafi' ? 2 : 1;

  const fajr = sunAngleTime(jd, 5 / 24, method.fajr, lat, 'ccw');
  const sunrise = sunAngleTime(jd, 6 / 24, 0.833, lat, 'ccw');
  const dhuhr = midDay(jd, 12 / 24);
  const asr = asrTime(jd, 13 / 24, asrFactor, lat);
  const sunset = sunAngleTime(jd, 18 / 24, 0.833, lat, 'cw');
  let isha;
  if (method.ishaInterval) isha = sunset + method.ishaInterval / 60;
  else isha = sunAngleTime(jd, 18 / 24, method.isha, lat, 'cw');

  const shift = tzH - lng / 15;
  const toMin = (t) => (Number.isFinite(t) ? Math.round((t + shift) * 60) : null);

  return {
    fajr: toMin(fajr),
    sunrise: toMin(sunrise),
    dhuhr: toMin(dhuhr),
    asr: toMin(asr),
    maghrib: toMin(sunset),
    isha: toMin(isha),
    source: 'local',
    method: methodKey,
    school,
  };
}

/** Qibla bearing from a point to the Kaaba, degrees clockwise from true north. */
export function qiblaBearing(lat, lng) {
  const kLat = 21.4225, kLng = 39.8262;
  const dLng = (kLng - lng) * DEG;
  const y = Math.sin(dLng);
  const x = Math.cos(lat * DEG) * Math.tan(kLat * DEG) - Math.sin(lat * DEG) * Math.cos(dLng);
  return (Math.atan2(y, x) / DEG + 360) % 360;
}

/** Gregorian -> Hijri (Kuwaiti algorithm), used when the API is unreachable. */
export function toHijri(date = new Date()) {
  const jd = Math.floor(julian(date.getFullYear(), date.getMonth() + 1, date.getDate()) + 0.5);
  const l0 = jd - 1948440 + 10632;
  const n = Math.floor((l0 - 1) / 10631);
  let l = l0 - 10631 * n + 354;
  const j = Math.floor((10985 - l) / 5316) * Math.floor((50 * l) / 17719) +
            Math.floor(l / 5670) * Math.floor((43 * l) / 15238);
  l = l - Math.floor((30 - j) / 15) * Math.floor((17719 * j) / 50) -
      Math.floor(j / 16) * Math.floor((15238 * j) / 43) + 29;
  const month = Math.floor((24 * l) / 709);
  const day = l - Math.floor((709 * month) / 24);
  const year = 30 * n + j - 30;
  return { day, month, year };
}

/** Which prayer window we are in, for ambience and adhkar suggestions. */
export function currentPeriod(times, now = new Date()) {
  const m = now.getHours() * 60 + now.getMinutes();
  if (m < times.fajr) return 'night';
  if (m < times.sunrise) return 'fajr';
  if (m < times.dhuhr) return 'morning';
  if (m < times.asr) return 'noon';
  if (m < times.maghrib) return 'afternoon';
  if (m < times.isha) return 'sunset';
  return 'night';
}

/** Next prayer key + minutes remaining; handles the after-Isha rollover. */
export function nextPrayer(times, now = new Date()) {
  const m = now.getHours() * 60 + now.getMinutes() + now.getSeconds() / 60;
  for (const key of PRAYER_KEYS) {
    const t = times[key];
    if (typeof t === 'number' && t > m) return { key, at: t, remaining: t - m };
  }
  return { key: 'fajr', at: times.fajr + 1440, remaining: 1440 - m + times.fajr, tomorrow: true };
}
