/* Where is this page in the Quran?

   Both sides are reduced to bare consonantal skeletons before anything is
   compared, then a query is anchored by short letter sequences and the best
   candidate positions are scored with a real alignment. Nothing here needs a
   network: the corpus is bundled.

   The answer is a passage (surah:ayah), never a printed page number, because
   page numbers belong to one printing and no two printings agree. */

import { TEXT, STARTS, REFS, PAGES } from '../data/corpus.js';

const K = 5;          // anchor length in letters
const CAP = 80;       // ignore anchors that occur more often than this: they carry no information
const CANDIDATES = 6; // positions scored with an alignment
const SLACK = 0.6;
const GAP = 14;      // a word must sit within this many letters of the last one to count as in sequence    // how far past the window a word may still be found, as a fraction of the query length

const DIAC = /[\u0610-\u061a\u064b-\u065f\u0670\u06d6-\u06ed\u0640]/g;
/* Letter forms that carry the same letter. The Uthmani text the app displays
   is written with U+06CC (Farsi yeh) and U+06A9 (keheh); an OCR engine may
   return either form, and the corpus was built with the folding applied. If
   the query side dropped them instead, a scan would lose a letter per word. */
const MAP = {
  'أ': 'ا', 'إ': 'ا', 'آ': 'ا', 'ٱ': 'ا', 'ى': 'ي', 'ی': 'ي',
  'ة': 'ه', 'ۃ': 'ه', 'ە': 'ه', 'ؤ': 'و', 'ئ': 'ي', 'ء': '', 'ک': 'ك',
};

/** Bare consonantal skeleton: no harakat, no spaces, no orthographic variants. */
export function skeleton(str) {
  let t = String(str).replace(DIAC, '');
  t = t.replace(/[أإآٱىةۃەؤئءیک]/g, (c) => MAP[c]);
  return t.replace(/[^\u0621-\u064a]/g, '');
}

/** The same reduction, one word at a time. */
export function skeletonWords(str) {
  return String(str)
    .split(/[^\u0621-\u064a\u0610-\u061a\u064b-\u065f\u0670\u06d6-\u06ed]+/)
    .map(skeleton)
    .filter((w) => w.length > 0);
}

let index = null;
function build() {
  index = new Map();
  for (let p = 0; p <= TEXT.length - K; p += 1) {
    const g = TEXT.slice(p, p + K);
    const at = index.get(g);
    if (at) at.push(p);
    else index.set(g, [p]);
  }
  for (const [g, at] of index) if (at.length > CAP) index.delete(g);
}

/* Page numbers are kept only as a weak prior between scans on the same
   printing. They are never the answer. */
function pageOf(i) { return PAGES[i]; }

function ayahAt(pos) {
  let lo = 0; let hi = STARTS.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (STARTS[mid] <= pos) lo = mid; else hi = mid - 1;
  }
  return lo;
}

function distance(a, b) {
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i += 1) {
    const cur = [i];
    for (let j = 1; j <= b.length; j += 1) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[b.length];
}

/** How many of the scanned words turn up, in order, inside the matched window.
    Letters alone cannot tell a Quran page from other Arabic: letter noise, a
    shuffled word list and a real page all land in the same similarity band.
    Word order can. This is the confidence the refusal path is built on. */
/** Find one scanned word at or after pos. Exact, plus the two edge slips that
    OCR actually makes: a letter glued on the front, a letter lost off the end.
    (Trying every letter substitution widened nothing and cost 30s a page.) */
function findWord(w, pos, end) {
  const at = TEXT.indexOf(w, pos);
  if (at >= 0 && at <= end) return at;
  if (w.length < 4) return -1;
  for (const cand of [w.slice(1), w.slice(0, -1)]) {
    const i = TEXT.indexOf(cand, pos);
    if (i >= 0 && i <= end) return i;
  }
  return -1;
}

function inOrder(words, start, length) {
  const end = start + length + Math.round(length * SLACK);
  let pos = Math.max(0, start - Math.round(length * 0.15));
  let hit = 0;
  let run = 0;
  let best = 0;
  for (const w of words) {
    if (w.length < 2) { hit += 1; continue; }
    const at = findWord(w, pos, Math.min(end, pos + GAP));
    if (at < 0) { run = 0; continue; }
    hit += 1;
    run += 1;
    if (run > best) best = run;
    pos = at + w.length;
  }
  return { frac: +(hit / Math.max(words.length, 1)).toFixed(3), run: best };
}

/**
 * Where is this page?
 * @param {string} raw the text as read off the page
 * @param {number} [priorPage] the page last confirmed, used as a weak prior
 * @returns {{ref:string,surah:number,ayah:number,page:number,score:number,margin:number,words:number,inOrder:number}|null}
 *          null when nothing anchors at all
 */


/* The visible range of a page, from the same page map the matcher uses. A
   photograph whose opening ayah cannot be pinned down is still a page: naming
   the page and the passage it carries is usable, naming the wrong single ayah
   is not. */
function pageBounds(page) {
  const refs = REFS.split('|');
  let first = -1;
  let last = -1;
  for (let k = 0; k < PAGES.length; k += 1) {
    if (PAGES[k] !== page) continue;
    if (first < 0) first = k;
    last = k;
  }
  return first < 0
    ? { first: null, last: null, firstIndex: 0, lastIndex: PAGES.length - 1 }
    : { first: refs[first], last: refs[last], firstIndex: first, lastIndex: last };
}


/* How much usable detail is in the photograph?
   Raw edge energy falls with brightness, so a sharp page photographed in a dim
   room looks blurry to a plain Laplacian and would be refused for the wrong
   reason. The page is contrast-normalised first (mean and spread put back to a
   fixed range), then the Laplacian variance is taken, so the same page lit and
   dimmed scores alike and only real loss of detail lowers the number. */
export function imageQuality(img) {
  const c = document.createElement('canvas');
  const w = 300;
  const h = Math.max(1, Math.round(((img.naturalHeight || img.height) || 400) * (w / ((img.naturalWidth || img.width) || 300))));
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  g.drawImage(img, 0, 0, w, h);
  const px = g.getImageData(0, 0, w, h).data;
  const n = w * h;
  const gray = new Float64Array(n);
  let mean = 0;
  for (let i = 0, j = 0; i < px.length; i += 4, j += 1) {
    const v = px[i] * 0.3 + px[i + 1] * 0.59 + px[i + 2] * 0.11;
    gray[j] = v;
    mean += v;
  }
  mean /= n;
  let varsum = 0;
  for (let j = 0; j < n; j += 1) varsum += (gray[j] - mean) ** 2;
  const sd = Math.sqrt(varsum / n) || 1;
  for (let j = 0; j < n; j += 1) gray[j] = ((gray[j] - mean) / sd) * 64 + 128;
  let s1 = 0; let s2 = 0; let m = 0;
  for (let y = 1; y < h - 1; y += 1) {
    for (let x = 1; x < w - 1; x += 1) {
      const i = y * w + x;
      const lap = 4 * gray[i] - gray[i - 1] - gray[i + 1] - gray[i - w] - gray[i + w];
      s1 += lap; s2 += lap * lap; m += 1;
    }
  }
  if (!m) return { sharpness: 0, contrast: sd };
  const mu = s1 / m;
  return { sharpness: +(s2 / m - mu * mu).toFixed(1), contrast: +sd.toFixed(1) };
}

/** The floor a page has to clear to be read at all.
   Measured with the contrast-normalised measure above, on the five dev pages and
   on dimmed copies of the same page: clean pages score 20,298 to 22,643, a page
   at 20% brightness scores 22,397 (so dim is not punished), a light blur at
   radius 2 scores 6,136 and radius 4 scores about 1,085. The floor sits between
   them with room on both sides. */
export const MIN_SHARPNESS = 8000;

export function matchPage(raw, priorPage, image) {
  /* When the caller holds the photograph, the guard runs here, so no caller can
     skip it by forgetting to check quality first. */
  /* Fails closed: without the photograph the guard cannot run, so a caller that
     forgets the third argument gets a refusal instead of an unchecked answer. */
  const quality = image ? imageQuality(image) : null;
  if (!quality || quality.sharpness < MIN_SHARPNESS) {
    return {
      ok: false,
      refused: 'image',
      quality,
      ref: null, surah: null, ayah: null, page: null,
      score: 0, margin: 0, words: 0, inOrder: 0, run: 0,
      pageFirstRef: null, pageLastRef: null, thin: true, contradiction: false, startRef: null,
    };
  }
  const q = skeleton(raw);
  if (q.length < K * 3) return null;
  if (!index) build();
  const words = skeletonWords(raw);

  const votes = new Map();
  for (let o = 0; o <= q.length - K; o += 1) {
    const at = index.get(q.slice(o, o + K));
    if (!at) continue;
    for (const p of at) {
      const off = p - o;
      votes.set(off, (votes.get(off) || 0) + 1);
    }
  }
  if (!votes.size) return null;

  const ranked = [...votes.entries()].sort((a, b) => b[1] - a[1]).slice(0, CANDIDATES);
  const scored = ranked.map(([off, v]) => {
    const start = Math.max(0, off);
    const win = TEXT.slice(start, start + q.length);
    let sim = 1 - distance(q, win) / Math.max(q.length, win.length, 1);
    if (priorPage) {
      const page = pageOf(ayahAt(start));
      sim += 0.06 * Math.exp(-Math.abs(page - priorPage) / 6);
    }
    return { start, v, sim };
  }).sort((a, b) => b.sim - a.sim);

  const best = scored[0];
  const second = scored[1] ? scored[1].sim : 0;

  /* The answer is the ayah the photograph itself opens on: the alignment
     starts where the page starts, so the ayah containing that first letter is
     on the page in his hand by construction. Never walk back to a page break
     from the page map: the print in front of him has different breaks, and a
     passage above his page is a wrong answer he can see. */
  /* Which ayah does the photograph actually open on? Not the ayah that
     contains the alignment offset: the alignment can slide thirty letters
     either way, and that is how a photograph of 5:24 comes back as its
     neighbour. The ayah is the one that carries the first word the reader
     can see, so the first few scanned words are located in the text and the
     ayah holding that word wins. */
  const firstSeen = (() => {
    /* The first words of a photograph are often the ones the engine reads
       worst: the top edge, the shadow of the hand, the rosette above the
       line. So the opening is not the first word returned, it is the first
       word that actually lands in the matched passage. Leading noise is
       skipped; the ayah is the one carrying the first word that is really
       there. */
    const lo = Math.max(0, best.start - 60);
    const hi = best.start + q.length;
    for (const w of words.slice(0, 25)) {
      if (w.length < 3) continue;
      const at = TEXT.indexOf(w, lo);
      if (at >= 0 && at <= hi) return at;
    }
    return best.start;
  })();
  const i = ayahAt(firstSeen);
  const page = PAGES[i];

  const ref = REFS.split('|')[i];
  const [surah, ayah] = ref.split(':').map(Number);
  const order = inOrder(words, best.start, q.length);
  const inOrderFrac = order.frac;
  /* The refusal gate. Measured on 20 real page photographs across two printings
     and on five kinds of not-a-mushaf input (an app screenshot of Arabic UI
     text, the adhkar, a shuffled word list, a repeated short surah, letter
     noise): real pages scored 0.095 and up, everything that was not a mushaf
     page scored 0.039 and below. Below the line the answer is "I could not
     read this page", never a guess.

     The similarity floor is the second half of it: a badly blurred page can
     still throw enough common words into the right order to pass the word
     check, but its alignment stays under 0.22, while every readable page in
     the same set aligned at 0.249 or better. */
  /* Refusal is the feature. Three hard checks, in the order they can fail:
     1. a thin read names nothing: too few words, or too few of them actually
        found on the page the matcher wants to name;
     2. a surah the named page does not carry is a contradiction, not a
        low-confidence answer, and is never shown;
     3. only then do the alignment scores decide. */
  const bounds = pageBounds(page);
  const refs = REFS.split('|');
  const surahsOnPage = new Set();
  for (let k = bounds.firstIndex; k <= bounds.lastIndex; k += 1) {
    surahsOnPage.add(Number(refs[k].split(':')[0]));
  }
  const pageText = TEXT.slice(
    STARTS[bounds.firstIndex] ?? 0,
    bounds.lastIndex + 1 < STARTS.length ? STARTS[bounds.lastIndex + 1] : TEXT.length,
  );
  /* A photograph of print carries hundreds of words; a rotated or badly read
     frame that still produced a plausible alignment carried 41. Below the floor
     the answer is a refusal. Exact word lookup is not used here: OCR noise means
     a correctly read page still returns words that are not verbatim in the text,
     so a lookup count would refuse good pages (measured: 7 of 53). */
  const thin = words.length < 55;
  const contradiction = surahsOnPage.size > 0 && !surahsOnPage.has(surah);
  const ok = !thin && !contradiction && inOrderFrac >= 0.07 && best.sim >= 0.235;
  /* diagnostics: which ayah the alignment itself starts in, next to the one
     the first recognised word lands in. They differ by one when the top line
     of the photograph is the tail of the previous ayah. */
  const startRef = REFS.split('|')[ayahAt(best.start)];
  return {
    startRef,
    pageFirstRef: bounds.first,
    pageLastRef: bounds.last,
    thin,
    contradiction,
    quality,
    ok,
    ref,
    surah,
    ayah,
    page,
    score: +best.sim.toFixed(3),
    margin: +(best.sim - second).toFixed(3),
    words: words.length,
    inOrder: inOrderFrac,
    run: order.run,
  };
}

