/* Share — an ayah card drawn in the app, from the words on screen.

   The card is a canvas: the app's own text and type, laid out at 1080×1920 and
   handed out as a PNG. Nothing here is a screenshot of the page, and nothing
   is produced outside the app. */

import { toAr, icon, toast, sheet, h } from './util.js';

const W = 1080;
const H = 1920;

const PAPER = '#F7F3EA';
const INK = '#121B16';
const BRONZE = '#8C6A34';
const RULE = '#C09A5B';
const FRAME = '#E4DAC6';
const FRAME2 = '#F2ECDF';
const MUTE = '#8B928A';
const SITE = 'velqora-b1r.pages.dev/akama/app';

const AYAH_FONT = '"Amiri Quran", "Amiri", serif';
const DISPLAY_FONT = '"Amiri", "Times New Roman", serif';
const UI_FONT = '"IBM Plex Sans Arabic", system-ui, sans-serif';

let fonts = null;

/** The three faces the card sets text in, loaded before the first draw. */
function ensureFonts() {
  if (!fonts) {
    const load = (spec) => (document.fonts ? document.fonts.load(spec) : Promise.resolve()).catch(() => {});
    fonts = Promise.all([
      load('400 92px "Amiri Quran"'),
      load('700 54px "Amiri"'),
      load('600 32px "IBM Plex Sans Arabic"'),
    ])
      .then(() => (document.fonts ? document.fonts.ready : null))
      .catch(() => {});
  }
  return fonts;
}

/** The mark that sits beside the name: two squares and a dot. */
function mark(ctx, cx, cy, size, color) {
  const u = size / 24;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(u, u);
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.1;
  ctx.strokeRect(-5.8, -5.8, 11.6, 11.6);
  ctx.save();
  ctx.rotate(Math.PI / 4);
  ctx.strokeRect(-5.8, -5.8, 11.6, 11.6);
  ctx.restore();
  ctx.beginPath();
  ctx.arc(0, 0, 3.1, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

function wrapLines(ctx, text, size, maxW) {
  ctx.font = `${size}px ${AYAH_FONT}`;
  const words = text.trim().split(/\s+/);
  const lines = [];
  let line = '';
  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if (line && ctx.measureText(next).width > maxW) {
      lines.push(line);
      line = word;
    } else {
      line = next;
    }
  }
  if (line) lines.push(line);
  return lines;
}

/** Draw one card. `text` is the ayah as the reader shows it, `ref` its place. */
export function drawCard(cv, { text, ref }) {
  /* The largest type that keeps the block inside a comfortable page, and never
     smaller than the size a share is actually read at on a phone. If a long
     ayah still needs more room, the card grows taller instead of the type
     shrinking into an unreadable block. */
  const maxW = W - 2 * 132;
  const MIN = 52;
  const MAX = 200;
  const LH = 1.72;
  const probe = document.createElement('canvas').getContext('2d');

  let size = MAX;
  let lines = [];
  for (; size >= MIN; size -= 2) {
    lines = wrapLines(probe, text, size, maxW);
    if (lines.length <= 8 && lines.length * size * LH <= 1080) break;
  }
  if (size < MIN) { size = MIN; lines = wrapLines(probe, text, size, maxW); }

  const lh = size * LH;
  const blockH = lines.length * lh;
  const top = 344;                       // the first line, under the name
  const foot = 240;                      // the rule and the site line
  const H = Math.max(1920, Math.ceil((top + blockH + 92 + 64 + foot) / 2) * 2);

  cv.width = W;
  cv.height = H;
  cv.dataset.fontSize = String(size);      // for the layout tests, not the image
  cv.dataset.lines = String(lines.length);
  const ctx = cv.getContext('2d');
  ctx.direction = 'rtl';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';

  ctx.fillStyle = PAPER;
  ctx.fillRect(0, 0, W, H);

  ctx.strokeStyle = FRAME;
  ctx.lineWidth = 2;
  ctx.strokeRect(64, 64, W - 128, H - 128);
  ctx.strokeStyle = FRAME2;
  ctx.strokeRect(78, 78, W - 156, H - 156);

  /* the name, with the mark beside it */
  ctx.font = `700 54px ${DISPLAY_FONT}`;
  const nameW = ctx.measureText('أكمة').width;
  const rowW = 48 + 18 + nameW;
  const left = (W - rowW) / 2;
  mark(ctx, left + 24, 198, 48, BRONZE);
  ctx.fillStyle = INK;
  ctx.textAlign = 'left';
  ctx.fillText('أكمة', left + 66, 202);

  /* the ayah */
  ctx.font = `${size}px ${AYAH_FONT}`;
  ctx.fillStyle = INK;
  ctx.textAlign = 'center';
  let y = top + lh / 2;
  for (const line of lines) {
    ctx.fillText(line, W / 2, y);
    y += lh;
  }

  /* the reference, under a short rule */
  const ruleY = top + blockH + 92;
  ctx.fillStyle = RULE;
  ctx.fillRect(W / 2 - 44, ruleY, 88, 2);
  ctx.font = `600 32px ${UI_FONT}`;
  ctx.fillStyle = BRONZE;
  if ('letterSpacing' in ctx) ctx.letterSpacing = '3px';
  ctx.fillText(ref, W / 2, ruleY + 64);
  if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';

  /* the foot */
  ctx.fillStyle = FRAME;
  ctx.fillRect(W / 2 - 105, H - 218, 210, 2);
  ctx.font = `400 22px ${UI_FONT}`;
  ctx.fillStyle = MUTE;
  if ('letterSpacing' in ctx) ctx.letterSpacing = '2px';
  ctx.fillText(SITE, W / 2, H - 166);
  if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';

  return cv;
}

function saveBlob(blob, name) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

const toBlob = (cv) => new Promise((resolve) => cv.toBlob(resolve, 'image/png'));

/** The card sheet: preview, step through the surah, share or save. */
export async function openShareSheet({ surahName, ayahs, start }) {
  await ensureFonts();

  let idx = ayahs.findIndex((a) => a.num === start);
  if (idx < 0) idx = 0;

  const cv = h('canvas', { class: 'share-canvas', role: 'img', 'aria-label': 'بطاقة الآية' });
  const view = h('div', { class: 'share-view' }, [cv]);
  const target = h('div', { class: 'share-target' });
  const caption = h('div', { class: 'share-caption' });
  const dim = h('div', { class: 'share-dim' });
  /* tapping the preview gives a taller window on a long card */
  view.addEventListener('click', () => view.classList.toggle('is-expanded'));
  const prevBtn = h('button', { class: 'btn btn--ghost btn--sm btn--icon', 'aria-label': 'الآية السابقة', html: icon('back') });
  const nextBtn = h('button', { class: 'btn btn--ghost btn--sm btn--icon', 'aria-label': 'الآية التالية', html: icon('next') });
  const shareBtn = h('button', { class: 'btn btn--primary btn--sm', 'data-act': 'share' }, 'مشاركة');
  const saveBtn = h('button', { class: 'btn btn--ghost btn--sm', 'data-act': 'save' }, 'حفظ الصورة');

  const paint = () => {
    const a = ayahs[idx];
    drawCard(cv, { text: a.text, ref: `${surahName} · ${toAr(a.num)}` });
    caption.textContent = `الآية ${toAr(a.num)} من ${toAr(ayahs.length)}`;
    /* say which ayah is about to be shared, before it is shared */
    target.textContent = `تشارك الآن: ${surahName} · الآية ${toAr(a.num)}`;
    /* any card taller than the standard 1080x1920 explains itself */
    const tall = cv.height > Math.round(cv.width * (1920 / 1080));
    dim.textContent = tall
      ? `بطاقة أطول من المعتاد ${toAr(cv.width)} × ${toAr(cv.height)} لأن الآية طويلة · اسحب داخل البطاقة، أو اضغط عليها لتغيير حجمها`
      : '';
    view.classList.toggle('is-tall', tall);
    /* a long card opens already expanded: the taller view is the default here */
    view.classList.toggle('is-expanded', tall);
    prevBtn.disabled = idx === 0;
    nextBtn.disabled = idx === ayahs.length - 1;
  };

  const name = () => `akama-ayah-${ayahs[idx].num}.png`;

  prevBtn.addEventListener('click', () => { if (idx > 0) { idx -= 1; paint(); } });
  nextBtn.addEventListener('click', () => { if (idx < ayahs.length - 1) { idx += 1; paint(); } });

  saveBtn.addEventListener('click', async () => {
    const blob = await toBlob(cv);
    if (!blob) { toast('تعذّر إنشاء الصورة'); return; }
    saveBlob(blob, name());
    toast('حُفظت البطاقة في التنزيلات');
  });

  shareBtn.addEventListener('click', async () => {
    const blob = await toBlob(cv);
    if (!blob) { toast('تعذّر إنشاء الصورة'); return; }
    const file = new File([blob], name(), { type: 'image/png' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({ files: [file] });
        return;
      } catch { /* the reader backed out of the share sheet: nothing to do */ }
      return;
    }
    saveBlob(blob, name());
    toast('حُفظت البطاقة. المشاركة غير متاحة في هذا المتصفح');
  });

  const body = h('div', { class: 'share-body' }, [
    target,
    view,
    caption,
    dim,
    h('div', { class: 'share-step' }, [prevBtn, nextBtn]),
    h('div', { class: 'share-actions' }, [shareBtn, saveBtn]),
  ]);

  paint();
  sheet({ title: 'مشاركة الآية', sub: 'بطاقة من الآية كما هي في المصحف', body });
}
