/* Which juz a place belongs to.

   The reading card calls juzOf with no apiJuz, so the bundled table is what it
   always shows. The table was checked against all 30 API-derived boundaries and
   against a full 6236-ayah sweep with zero differences, so it is the source of
   truth, not a fallback guess. The optional `apiJuz` argument stays for callers
   that do hold a real API juz: a real 1..30 wins, anything else falls through to
   the table, so a blank or a null is never shown. */
import { JUZ } from '../data/juz.js';

/** juz number for a place, 1..30. `apiJuz` wins when it is a real juz number. */
export function juzOf(surah, ayah, apiJuz) {
  const n = Number(apiJuz);
  if (Number.isInteger(n) && n >= 1 && n <= 30) return n;
  const s = Number(surah) || 1;
  const a = Number(ayah) || 1;
  let found = 1;
  for (const [j, js, ja] of JUZ) {
    if (s > js || (s === js && a >= ja)) found = j;
    else break;
  }
  return found;
}

/** first ayah of a juz, for the boundary tests and for saying where it starts */
export function juzStart(juz) {
  const row = JUZ.find(([j]) => j === Number(juz));
  return row ? { surah: row[1], ayah: row[2] } : null;
}
