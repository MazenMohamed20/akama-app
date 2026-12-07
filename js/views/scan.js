/* وصلة — from a photograph of a page to the place in the reader.

   The answer is a passage, never a page number: page numbers belong to one
   printing and no two printings agree. Nothing moves the saved place on its
   own; a scan suggests, the reader confirms. */

import { saveQuran } from '../store.js';
import { SURAHS } from '../../data/surahs.js';
import { toAr, icon, toast } from '../util.js';
import { topbar } from '../ui.js';
import { matchPage } from '../match.js';

let worker = null;

function loadScript(src) {
  return new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = src;
    s.onload = resolve;
    s.onerror = () => reject(new Error('load'));
    document.head.append(s);
  });
}

async function getWorker(onProgress) {
  if (worker) return worker;
  if (!window.Tesseract) await loadScript('vendor/tesseract/tesseract.min.js');
  worker = await window.Tesseract.createWorker('ara', 1, {
    workerPath: 'vendor/tesseract/worker.min.js',
    corePath: 'vendor/tesseract/tesseract-core-simd-lstm.wasm.js',
    langPath: 'vendor/tesseract',
    gzip: true,
    logger: (m) => onProgress(m),
  });
  return worker;
}

/** A page photograph, made as easy to read as it can be: bigger than a phone
    thumbnail, flat grey, and stretched to the ink it actually has. */
function prepare(file) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const max = 1500;
      const k = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * k);
      c.height = Math.round(img.height * k);
      const ctx = c.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(img, 0, 0, c.width, c.height);
      const d = ctx.getImageData(0, 0, c.width, c.height);
      const px = d.data;
      const hist = new Uint32Array(256);
      for (let i = 0; i < px.length; i += 4) {
        const g = (px[i] * 0.299 + px[i + 1] * 0.587 + px[i + 2] * 0.114) | 0;
        px[i] = px[i + 1] = px[i + 2] = g;
        hist[g] += 1;
      }
      const total = (px.length / 4) | 0;
      let lo = 0; let hi = 255; let acc = 0;
      for (let v = 0; v < 256; v += 1) { acc += hist[v]; if (acc > total * 0.02) { lo = v; break; } }
      acc = 0;
      for (let v = 255; v >= 0; v -= 1) { acc += hist[v]; if (acc > total * 0.02) { hi = v; break; } }
      const span = Math.max(1, hi - lo);
      for (let i = 0; i < px.length; i += 4) {
        const v = Math.max(0, Math.min(255, ((px[i] - lo) / span) * 255)) | 0;
        px[i] = px[i + 1] = px[i + 2] = v;
      }
      ctx.putImageData(d, 0, 0);
      resolve(c);
    };
    img.onerror = () => reject(new Error('image'));
    img.src = URL.createObjectURL(file);
  });
}

/** The same page held another way round: a quarter turn, or mirrored. */
function orient(src, deg, mirror) {
  const turn = ((deg % 360) + 360) % 360;
  const swap = turn === 90 || turn === 270;
  const c = document.createElement('canvas');
  c.width = swap ? src.height : src.width;
  c.height = swap ? src.width : src.height;
  const ctx = c.getContext('2d');
  ctx.translate(c.width / 2, c.height / 2);
  ctx.rotate((turn * Math.PI) / 180);
  if (mirror) ctx.scale(-1, 1);
  ctx.drawImage(src, -src.width / 2, -src.height / 2);
  return c;
}

function toBlob(canvas) {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('blob'))), 'image/png');
  });
}

/* ON, and gated.

   Independent QA of an earlier build found a real print scan answered as the
   wrong passage: a Madani page accepted as 1:7 upright, as 28:82 upside down
   and as 85:13 sideways, with dark and blurred captures accepted wrong as well.
   That is the failure this scanner is built to avoid, so the answer path now
   has to clear four gates before it names anything, and refusing is a normal
   outcome:

     1. the photograph itself has to be readable: a contrast-normalised
        Laplacian sharpness score (MIN_SHARPNESS in js/match.js) is taken
        before any text is matched, and a soft capture is refused there;
     2. the read has to be substantial: under 55 recognised words is refused
        as a thin read, because a rotated or badly read frame can still produce
        a plausible-looking alignment;
     3. a page that does not carry the surah that was read is treated as a
        contradiction and never shown;
     4. only then do the alignment numbers decide, on word order and on
        similarity, and below either floor the answer is "I could not read
        this page" rather than a guess.

   The turn-and-retry path is narrow for the same reason: a page is only tried
   a quarter turn round when the upright read produced words that fail to
   align, never when the upright read was simply unreadable.

   No accuracy rate is claimed here. The regression fixtures in
   tests/match.test.mjs carry the only measured numbers, and one fixture
   (d524) is a known wrong answer that is recorded rather than hidden. */
export const SCAN_PAUSED = false;

function renderPaused(root) {
  root.innerHTML = `
  <div class="screen scan">
    ${topbar({ title: 'وصلة', sub: 'متوقّفة مؤقتًا', back: true })}
    <div class="screen-body">
      <div class="scan-paused">
        <div class="scan-paused-title">وصلة متوقّفة مؤقتًا</div>
        <p class="scan-paused-text">قارئ الصفحات موقوف لحد ما نصلّح مشكلة في التعرّف على الصفحة: في حالات كان بيقول صفحة وهو مش متأكد منها، والأصح إنه يقول مش قادر يقراها بدل ما يوديك مكان غلط.</p>
        <p class="scan-paused-text">المصحف والأذكار والورد والمسبحة والمواقيت شغالين زي ما هم، ومكانك المحفوظ في المصحف ما اتغيّرش.</p>
        <a class="btn btn--ghost btn--sm" href="#/quran">افتح المصحف</a>
      </div>
    </div>
  </div>`;
}

export function render(root) {
  if (SCAN_PAUSED) { renderPaused(root); return; }
  root.innerHTML = `
  <div class="screen scan">
    ${topbar({ title: 'وصلة', sub: 'صفحة من مصحفك، إلى مكانها هنا', back: true })}
    <div class="screen-body">
      <p class="scan-intro">صوّر صفحة من المصحف اللي بتقرأ فيه. أقرأ كلماتها وأعرف السورة، وأوريك المكان قبل ما ألمسه. الكتاب اللي في إيدك مش لازم يكون بنفس ترتيب الصفحات اللي هنا.</p>

      <div class="scan-stage" id="stage">
        <button class="scan-pick" data-act="pick">
          <span class="scan-pick-icon">${icon('camera')}</span>
          <span class="scan-pick-label">صوّر صفحتك</span>
          <span class="scan-pick-sub">الكاميرا أو من صور الموبايل</span>
        </button>
      </div>

      <div class="scan-progress" id="prog" hidden><i></i></div>
      <p class="scan-status" id="status" hidden></p>
      <div class="scan-result" id="result"></div>
      <p class="scan-fine">الصور بتتقرأ على تليفونك ومش بتتبعت لحد. المحرك بيتحمّل أول مرة بس، وبعدها بيشتغل من غير نت.</p>
    </div>
    <input type="file" id="shot" accept="image/*" capture="environment" hidden>
  </div>`;

  const stage = root.querySelector('#stage');
  const input = root.querySelector('#shot');
  const prog = root.querySelector('#prog');
  const bar = prog.querySelector('i');
  const statusEl = root.querySelector('#status');
  const resultEl = root.querySelector('#result');
  let busy = false;

  const say = (text) => {
    statusEl.hidden = !text;
    statusEl.textContent = text || '';
  };

  const refuse = (title, detail) => {
    resultEl.innerHTML = `
      <div class="scan-verdict">
        <div class="scan-verdict-title">${title}</div>
        <div class="scan-verdict-text">${detail}</div>
        <button class="btn btn--ghost btn--sm" data-act="pick">صوّر تاني</button>
      </div>`;
  };

  const run = async (file) => {
    if (busy) return;
    busy = true;
    resultEl.innerHTML = '';
    say('بجهّز الصورة…');
    prog.hidden = false;
    bar.style.width = '4%';
    stage.innerHTML = `<img class="scan-shot" id="shotPreview" alt="الصفحة اللي صوّرتها">`;
    root.querySelector('#shotPreview').src = URL.createObjectURL(file);

    try {
      const base = await prepare(file);
      const w = await getWorker((m) => {
        if (m.status === 'recognizing text') bar.style.width = `${8 + Math.round(m.progress * 40)}%`;
        else if (m.progress) bar.style.width = `${Math.min(8, Math.round(m.progress * 8))}%`;
      });

      /* However he is holding the phone: the page is read as it lies, and if
         the words do not come out in one position the same page is tried a
         quarter turn round and then mirrored. Nothing is guessed from the
         picture; the orientation that reads is the orientation that wins. */
      const ways = [[0, false], [90, false], [180, false], [270, false], [0, true]];
      let hit = null;
      for (let i = 0; i < ways.length; i += 1) {
        const [deg, mirror] = ways[i];
        say(i === 0 ? 'بقرأ الصفحة…' : 'بجرّب وضع تاني للصورة…');
        const uprightFrame = orient(base, deg, mirror);
        const { data } = await w.recognize(await toBlob(uprightFrame));
        bar.style.width = `${Math.round(((i + 1) / ways.length) * 100)}%`;
        /* the image goes with the text so the quality guard runs for a real
           user, not only in the test hook */
        const h = matchPage((data && data.text) || '', null, uprightFrame);
        /* A page that is already the right way up but too poor to read must
           be refused, not turned. Turning a real page and reading it again
           produced a confident wrong answer on a page that was simply
           unreadable upright, which is the one failure that must not happen.
           So the turn is only tried when the upright read found nothing to
           speak of. */
        const upright = i === 0;
        /* Turning is for a page that is the wrong way up, and that page reads
           its words cleanly while failing to align. A page whose words are
           mush is unreadable whatever way you hold it, and turning it only
           invents a confident answer. Measured: a sideways page reads at 0.52
           on word order while failing the gate; an unreadable upright page
           reads at 0.15. */
        const worthTurning = !h || (!h.ok && h.inOrder >= 0.3);
        /* Kept for diagnosis only: the last text the engine returned, so a
           scan that lands in the wrong place can be read back rather than
           guessed at. Nothing in the interface reads it. */
        try { window.__akamaLastScan = { text: (data && data.text) || '', hit: h, deg, mirror }; } catch { /* ignore */ }
        if (h && h.ok) { hit = h; break; }
        if (upright && !worthTurning) break;
      }
      bar.style.width = '100%';

      if (!hit) {
        say('');
        refuse('مقدرتش أقرا الصفحة', 'مالقيتش كلام مصحف واضح في الصورة. قرّب الكاميرا شوية، خلّي الصفحة كلها في الكادر، وجرّب في نور أحسن.');
        return;
      }
      if (!hit.ok) {
        say('');
        refuse('الصورة مش واضحة كفاية', 'لاقيت كلام، بس مش متأكد من الصفحة، ومش هحفظ حاجة على الشك. جرّب تصوّرها تاني وهي مسطحة وفي نور ثابت.');
        return;
      }
      if (hit.inOrder < 0.07) {
        say('');
        refuse('محتاج صورة أوضح', 'قربت أوصل، بس التأكد ضعيف. صوّر الصفحة تاني من فوقها مباشرة.');
        return;
      }

      /* The card names the page and the passage it carries. It never names a
         single ayah: the alignment pins the page far better than it pins the
         opening ayah (measured: page 300 read correctly named ayah 57 for a
         page that starts at 18:54), and one confident wrong ayah is worse than
         an honest page. */
      const [firstS, firstA] = String(hit.pageFirstRef || hit.ref).split(':').map(Number);
      const [lastS, lastA] = String(hit.pageLastRef || hit.ref).split(':').map(Number);
      const meta = SURAHS.find((s) => s.n === firstS);
      const lastMeta = SURAHS.find((s) => s.n === lastS);
      const from = `${toAr(firstS)}:${toAr(firstA)}`;
      const to = `${toAr(lastS)}:${toAr(lastA)}`;
      say('');
      resultEl.innerHTML = `
        <div class="scan-found">
          <div class="scan-found-head">
            <span class="scan-found-page">صفحة ${toAr(hit.page)}</span>
            <span class="scan-found-tag">تقريبي</span>
          </div>
          <p class="scan-found-range">من ${from} إلى ${to}</p>
          <p class="scan-found-surah">${meta ? meta.name : toAr(firstS)}${lastS !== firstS && lastMeta ? ` · ${lastMeta.name}` : ''}</p>
          <p class="scan-found-note">هتفتح على أول الصفحة؛ الآية نفسها مش متحدّدة بدقة.</p>
          <div class="scan-found-acts">
            <button class="btn btn--primary btn--sm" data-act="open">افتح هنا</button>
            <button class="btn btn--ghost btn--sm" data-act="pick">صوّر تاني</button>
          </div>
        </div>`;
      stage.classList.add('is-done');
      resultEl.dataset.surah = String(firstS);
      resultEl.dataset.ayah = String(firstA);
      resultEl.dataset.page = String(hit.page);

      const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      setTimeout(() => {
        const acts = resultEl.querySelector('.scan-found-acts');
        (acts || resultEl).scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'center' });
      }, 460);


    } catch (err) {
      say('');
      refuse('حصلت مشكلة في القراءة', 'المحرك مقدرش يقرا الصورة. جرّب تصوّرها تاني.');
    } finally {
      busy = false;
      prog.hidden = true;
      bar.style.width = '0';
    }
  };

  root.addEventListener('click', (e) => {
    if (e.target.closest('[data-act="pick"]')) { input.value = ''; input.click(); return; }
    const open = e.target.closest('[data-act="open"]');
    if (open) {
      const surah = Number(resultEl.dataset.surah);
      const ayah = Number(resultEl.dataset.ayah);
      if (!surah || !ayah) return;
      saveQuran({ surah, ayah });
      const page = Number(resultEl.dataset.page);
      toast(page
        ? `حُفظ الموضع عند صفحة ${toAr(page)}`
        : `حُفظ الموضع عند ${SURAHS.find((s) => s.n === surah).name}`);
      location.hash = `#/quran/${surah}`;
    }
  });

  input.addEventListener('change', () => {
    const file = input.files && input.files[0];
    if (file) run(file);
  });
}
