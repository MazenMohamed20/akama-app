/* HadeethEnc.com — authentic hadiths with explanation, benefits and grading,
   translated into many languages. Public API, CORS open:
   https://hadeethenc.com/api/v1  (docs: https://hadeethenc.com/api-docs/).

   The hadith text, its grading, explanation, benefits, word meanings and
   reference are shown exactly as the API returns them. Every hadith carries
   its source line and a link to its page on HadeethEnc.com. */

import { storage } from './util.js';
import { fetchJSON } from './api.js';

const BASE = 'https://hadeethenc.com/api/v1';

export const SOURCE = 'HadeethEnc.com';
export const SOURCE_URL = 'https://hadeethenc.com';

const LIST_TTL = 7 * 24 * 3600e3;
const HADITH_TTL = 30 * 24 * 3600e3;

export const pageUrl = (lang, id) => `https://hadeethenc.com/${lang === 'en' ? 'en' : 'ar'}/browse/hadith/${id}`;

function fresh(hit, ttl) {
  return hit && hit.at && Date.now() - hit.at < ttl;
}

/** Top-level and nested categories for a language. */
export async function categories(lang) {
  const ck = `he.c.${lang}`;
  const hit = storage.get(ck, null);
  if (fresh(hit, LIST_TTL) && Array.isArray(hit.items) && hit.items.length) return hit.items;
  const rows = await fetchJSON(`${BASE}/categories/list/?language=${lang}`, 12000);
  if (!Array.isArray(rows) || !rows.length) throw new Error('hadeethenc: no categories');
  const items = rows.map((c) => ({
    id: String(c.id),
    title: String(c.title || ''),
    parent: c.parent_id ? String(c.parent_id) : null,
    count: Number(c.hadeeths_count || 0),
  }));
  storage.set(ck, { at: Date.now(), items });
  return items;
}

/** One page of hadiths in a category: { rows:[{id,title}], page, lastPage, total } */
export async function hadiths(lang, categoryId, page = 1, perPage = 20) {
  const ck = `he.l.${lang}.${categoryId}.${page}`;
  const hit = storage.get(ck, null);
  if (fresh(hit, LIST_TTL) && Array.isArray(hit.rows) && hit.rows.length) return hit;
  const j = await fetchJSON(
    `${BASE}/hadeeths/list/?language=${lang}&category_id=${categoryId}&page=${page}&per_page=${perPage}`,
    12000,
  );
  const rows = (j?.data || []).map((r) => ({ id: String(r.id), title: String(r.title || '') }));
  if (!rows.length) throw new Error('hadeethenc: empty page');
  const out = {
    at: Date.now(),
    rows,
    page: Number(j?.meta?.current_page || page),
    lastPage: Number(j?.meta?.last_page || page),
    total: Number(j?.meta?.total_items || rows.length),
  };
  storage.set(ck, out);
  return out;
}

/** One hadith, full: text, grade, attribution, explanation, benefits,
    word meanings and reference — all verbatim. */
export async function hadith(lang, id) {
  const ck = `he.h.${lang}.${id}`;
  const hit = storage.get(ck, null);
  if (fresh(hit, HADITH_TTL) && hit.item) return hit.item;
  const d = await fetchJSON(`${BASE}/hadeeths/one/?language=${lang}&id=${encodeURIComponent(id)}`, 12000);
  if (!d || !d.id) throw new Error('hadeethenc: no hadith');
  const list = (v) => (Array.isArray(v) ? v : (typeof v === 'string' && v.trim().startsWith('[') ? JSON.parse(v) : (v ? [v] : [])));
  const item = {
    id: String(d.id),
    lang,
    title: String(d.title || ''),
    text: String(d.hadeeth || ''),
    grade: String(d.grade || ''),
    attribution: String(d.attribution || ''),
    explanation: String(d.explanation || ''),
    hints: list(d.hints).map(String),
    words: list(d.words_meanings).filter((w) => w && w.word).map((w) => ({ word: String(w.word), meaning: String(w.meaning || '') })),
    reference: String(d.reference || ''),
    translations: Array.isArray(d.translations) ? d.translations : [],
    arabic: {
      text: String(d.hadeeth_ar || ''),
      grade: String(d.grade_ar || ''),
      attribution: String(d.attribution_ar || ''),
    },
  };
  storage.set(ck, { at: Date.now(), item });
  return item;
}
