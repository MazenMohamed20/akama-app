/* QuranEnc.com — reviewed translations of the meanings of the Quran.
   Public API, no key, CORS open: https://quranenc.com/api/v1
   (docs: https://quranenc.com/en/home/api, summary: /llms.txt).

   What the app takes from QuranEnc: the translation text and its footnotes,
   shown exactly as the API returns them, under the translation's own name and
   version. The Arabic the reader sees is the app's own text (AlQuran Cloud /
   Quran.com, see data/corpus.source.json); the `arabic_text` field this API
   also returns is never displayed. */

import { storage } from './util.js';
import { fetchJSON } from './api.js';

const BASE = 'https://quranenc.com/api/v1';

export const SOURCE = 'QuranEnc.com';
export const SOURCE_URL = 'https://quranenc.com';
export const API_DOC = 'https://quranenc.com/en/home/api';

const LIST_KEY = 'qe.list';
const LIST_TTL = 7 * 24 * 3600e3;
const SURA_TTL = 180 * 24 * 3600e3;

let listCache = null;

/** The compact projection kept on the device: 78 translations, ~14 KB. */
function compact(rows, enTitles) {
  return rows.map((t) => ({
    key: t.key,
    iso: t.language_iso_code || '',
    dir: t.direction === 'rtl' ? 'rtl' : 'ltr',
    version: String(t.version || ''),
    titleAr: t.title,
    titleEn: enTitles.get(t.key) || t.title,
  }));
}

/** Every translation QuranEnc publishes, with its Arabic and English title and
    its current version number. Cached for a week. */
export async function translations() {
  if (listCache) return listCache;
  const cached = storage.get(LIST_KEY, null);
  if (cached && Array.isArray(cached.items) && cached.items.length &&
      Date.now() - (cached.at || 0) < LIST_TTL) {
    listCache = cached.items;
    return listCache;
  }
  const [ar, en] = await Promise.all([
    fetchJSON(`${BASE}/translations/list?localization=ar`, 12000),
    fetchJSON(`${BASE}/translations/list?localization=en`, 12000),
  ]);
  const rows = ar?.translations;
  if (!Array.isArray(rows) || !rows.length) throw new Error('quranenc: empty translation list');
  const enTitles = new Map((en?.translations || []).map((t) => [t.key, t.title]));
  const items = compact(rows, enTitles);
  storage.set(LIST_KEY, { at: Date.now(), items });
  listCache = items;
  return items;
}

export function findTranslation(items, key) {
  return (items || []).find((t) => t.key === key) || null;
}

/** One surah of one translation: { key, sura, ayahs:[{aya,text,footnotes}] }.
    `text` and `footnotes` are kept verbatim. */
export async function surahTranslation(key, sura) {
  const ck = `qe.s.${key}.${sura}`;
  const cached = storage.get(ck, null);
  if (cached && Array.isArray(cached.ayahs) && cached.ayahs.length &&
      Date.now() - (cached.at || 0) < SURA_TTL) {
    return cached;
  }
  const j = await fetchJSON(`${BASE}/translation/sura/${encodeURIComponent(key)}/${sura}`, 15000);
  const rows = j?.result;
  if (!Array.isArray(rows) || !rows.length) throw new Error('quranenc: no translation for this surah');
  const out = {
    key,
    sura,
    at: Date.now(),
    ayahs: rows.map((r) => ({
      aya: Number(r.aya),
      text: String(r.translation ?? ''),
      footnotes: String(r.footnotes ?? ''),
    })),
  };
  storage.set(ck, out);
  return out;
}
