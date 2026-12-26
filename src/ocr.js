// Reads a timetable photo entirely on this computer. Photos are never uploaded.
import { createWorker } from 'tesseract.js';
import { onlyPlace, parseTimetable } from './lib.js';

// The single-file build carries these inside the page; the web build keeps them beside it.
async function payload(id) {
  const el = document.getElementById(id);
  if (el) return Uint8Array.from(atob(el.textContent.trim()), (c) => c.charCodeAt(0));
  const r = await fetch(`ocr/${id}.bin`);
  if (!r.ok) throw new Error('The photo reader has not finished downloading. Connect to the internet once and try again.');
  return new Uint8Array(await r.arrayBuffer());
}

let workerPromise, onProgress = () => {};
function getWorker() {
  workerPromise ||= (async () => {
    const [core, script, lang] = await Promise.all(['ocr-core', 'ocr-worker', 'ocr-lang'].map(payload));
    // tesseract.js 7 mishandles language data passed in directly, so hand it over as if it were a download.
    let packed = '';
    for (let i = 0; i < lang.length; i += 32768) packed += String.fromCharCode(...lang.subarray(i, i + 32768));
    const localLang = `self.fetch=((f)=>(u)=>/traineddata/.test(u)?Promise.resolve(new Response(Uint8Array.from(atob("${btoa(packed)}"),(c)=>c.charCodeAt(0)))):f(u))(self.fetch);\n`;
    const url = URL.createObjectURL(new Blob([localLang, core, '\n;\n', script], { type: 'text/javascript' }));
    const worker = await new Promise((resolve, reject) => { createWorker('eng', 1, {
      langPath: 'http://local', workerPath: url, workerBlobURL: false, cacheMethod: 'none',
      logger: (m) => { if (m.status === 'recognizing text') onProgress(m.progress); },
      errorHandler: (e) => reject(new Error(String(e))),
    }).then(resolve, reject); });
    await worker.setParameters({ preserve_interword_spaces: '1', user_defined_dpi: '300' });
    return worker;
  })().catch((e) => { workerPromise = null; throw e; });
  return workerPromise;
}

function draw(source, w, h, angle = 0) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.fillStyle = '#fff'; g.fillRect(0, 0, w, h);
  g.imageSmoothingQuality = 'high';
  g.translate(w / 2, h / 2); g.rotate(angle); g.drawImage(source, -w / 2, -h / 2, w, h);
  return c;
}

function greyscale(canvas) {
  const { width: w, height: h } = canvas, px = canvas.getContext('2d').getImageData(0, 0, w, h).data;
  const grey = new Uint8Array(w * h);
  for (let i = 0, j = 0; j < grey.length; i += 4, j++) grey[j] = (px[i] * 77 + px[i + 1] * 150 + px[i + 2] * 29) >> 8;
  return grey;
}

function middle(grey) {
  const bins = new Uint32Array(256);
  for (const v of grey) bins[v]++;
  let v = 0;
  for (let n = 0; n < grey.length / 2; v++) n += bins[v];
  return v;
}

// Marks pixels darker than their surroundings, which copes with shadows and coloured cells.
function darkMap(grey, w, h, r) {
  const sum = new Float64Array((w + 1) * (h + 1));
  for (let y = 0; y < h; y++) for (let x = 0, row = 0; x < w; x++) { row += grey[y * w + x]; sum[(y + 1) * (w + 1) + x + 1] = sum[y * (w + 1) + x + 1] + row; }
  const dark = new Uint8Array(w * h), mean = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const x0 = Math.max(0, x - r), x1 = Math.min(w, x + r + 1), y0 = Math.max(0, y - r), y1 = Math.min(h, y + r + 1);
    const m = (sum[y1 * (w + 1) + x1] - sum[y0 * (w + 1) + x1] - sum[y1 * (w + 1) + x0] + sum[y0 * (w + 1) + x0]) / ((x1 - x0) * (y1 - y0));
    mean[y * w + x] = m; dark[y * w + x] = grey[y * w + x] < m - 12 ? 1 : 0;
  }
  return { dark, mean };
}

// Finds the small rotation that makes rows line up best.
function skew(source) {
  const w = 700, h = Math.round(700 * source.height / source.width);
  const { dark } = darkMap(greyscale(draw(source, w, h)), w, h, 8), pts = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (dark[y * w + x]) pts.push(x - w / 2, y);
  let best = 0, bestScore = -1;
  for (let deg = -6; deg <= 6; deg += 0.25) {
    const t = Math.tan((deg * Math.PI) / 180), rows = new Uint32Array(h * 2);
    for (let i = 0; i < pts.length; i += 2) rows[Math.round(pts[i + 1] - pts[i] * t + h / 2)]++;
    let score = 0;
    for (const v of rows) score += v * v;
    score *= deg === 0 ? 1.02 : 1;
    if (score > bestScore) { bestScore = score; best = deg; }
  }
  return (-best * Math.PI) / 180;
}

function ruledLines(dark, w, h) {
  const find = (len, count, at, min) => {
    const runs = [];
    for (let j = 0; j < count; j++) for (let i = 0, start = -1, miss = 0; i <= len; i++) {
      if (i < len && at(i, j)) { if (start < 0) start = i; miss = 0; } else if (start >= 0 && (++miss > 1 || i === len)) {
        if (i - miss - start >= min) runs.push({ at: j, a: start, b: i - miss });
        start = -1; miss = 0;
      }
    }
    return runs;
  };
  return {
    h: find(w, h, (i, j) => dark[j * w + i], w * 0.06).map((r) => ({ y: r.at, x0: r.a, x1: r.b })),
    v: find(h, w, (i, j) => dark[i * w + j], Math.max(w * 0.045, 70)).map((r) => ({ x: r.at, y0: r.a, y1: r.b })),
  };
}

export async function readTimetable(file, progress) {
  onProgress = progress;
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const w = Math.round(Math.max(2000, Math.min(2400, bmp.width * 2))), h = Math.round(w * bmp.height / bmp.width);
  if (h > 5000) throw new Error('That picture is very tall. Crop it to the timetable and try again.');
  const canvas = draw(bmp, w, h, skew(bmp));
  const grey = greyscale(canvas);
  if (middle(grey) < 100) for (let i = 0; i < grey.length; i++) grey[i] = 255 - grey[i]; // dark-mode screenshot
  const { dark, mean } = darkMap(grey, w, h, 18), lines = ruledLines(dark, w, h);
  // Rub the ruled lines out so the recogniser does not read them as letters.
  const wipe = (x, y) => { for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const i = (y + dy) * w + x + dx; if (i >= 0 && i < grey.length) grey[i] = Math.max(grey[i], mean[i] + 14 > 255 ? 255 : mean[i] + 14); } };
  for (const l of lines.h) for (let x = l.x0; x < l.x1; x++) wipe(x, l.y);
  for (const l of lines.v) for (let y = l.y0; y < l.y1; y++) wipe(l.x, y);
  // Flatten shadows and cell colours to black text on white, flipping light text on a dark header.
  const back = darkMap(grey, w, h, 40).mean, g = canvas.getContext('2d'), img = g.createImageData(w, h), mid = middle(grey);
  for (let i = 0, j = 0; j < grey.length; i += 4, j++) {
    const m = back[j] + 1, ratio = m < mid * 0.55 ? (m + 20) / (grey[j] + 20) : (grey[j] + 1) / m;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = Math.max(0, Math.min(255, (ratio - 0.3) * 420)); img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const worker = await getWorker();
  const look = async (mode) => {
    await worker.setParameters({ tessedit_pageseg_mode: mode });
    const { data } = await worker.recognize(canvas, {}, { blocks: true });
    return (data.blocks || []).flatMap((b) => b.paragraphs.flatMap((p) => p.lines.flatMap((l) => l.words)))
      .filter((x) => x.confidence > 20).map((x) => ({ text: x.text, conf: x.confidence, ...x.bbox }));
  };
  const words = await look('11');
  let items = parseTimetable(words, lines);
  // A class with a room but no name means a word was skipped, so look again another way.
  if (items.some((i) => onlyPlace(i.title))) {
    const free = (n) => !words.some((o) => Math.min(o.x1, n.x1) > Math.max(o.x0, n.x0) && Math.min(o.y1, n.y1) > Math.max(o.y0, n.y0));
    words.push(...(await look('6')).filter((n) => n.conf > 60 && /[a-z]{3}/i.test(n.text) && free(n)));
    items = parseTimetable(words, lines);
  }
  return { items, words, lines, canvas };
}
