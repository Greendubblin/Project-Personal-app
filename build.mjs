// Builds the app two ways from the same source:
//   docs/        the installable web app that GitHub Pages serves (phone and computer)
//   My App.html  one file with everything inside, for a computer with no internet at all
import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { icons } from './icons.mjs';

const nm = (p) => readFileSync(`node_modules/${p}`), b64 = (p) => nm(p).toString('base64');
const out = await build({ entryPoints: ['src/app.js'], bundle: true, minify: true, write: false, format: 'iife', target: ['chrome100', 'safari16.4'], mainFields: ['browser', 'module', 'main'] });
const js = out.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
const font = (family, file) => `@font-face{font-family:"${family}";src:url(data:font/woff2;base64,${b64(`@fontsource-variable/${file}`)}) format("woff2");font-weight:200 800}`;
const css = [font('Bricolage', 'bricolage-grotesque/files/bricolage-grotesque-latin-wght-normal.woff2'), font('Instrument', 'instrument-sans/files/instrument-sans-latin-wght-normal.woff2'), readFileSync('src/style.css', 'utf8')].join('\n');
const ocr = { 'ocr-core': 'tesseract.js-core/tesseract-core-simd-lstm.wasm.js', 'ocr-worker': 'tesseract.js/dist/worker.min.js', 'ocr-lang': '@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz' };
const page = (head, data) => readFileSync('src/index.html', 'utf8').replace('<!--HEAD-->', () => head).replace('/*CSS*/', () => css).replace('<!--DATA-->', () => data).replace('/*JS*/', () => js);

writeFileSync('My App.html', page('', Object.entries(ocr).map(([id, p]) => `<script type="text/plain" id="${id}">${b64(p)}</script>`).join('\n')));

mkdirSync('docs/ocr', { recursive: true });
const files = {
  'index.html': page('<link rel="manifest" href="manifest.webmanifest">\n<link rel="icon" href="icon-192.png">\n<link rel="apple-touch-icon" href="icon-180.png">\n<meta name="apple-mobile-web-app-title" content="My App">', ''),
  'manifest.webmanifest': JSON.stringify({ name: 'My App', short_name: 'My App', id: './', start_url: './', scope: './', display: 'standalone', background_color: '#e9efed', theme_color: '#0c5a50', icons: [192, 512].map((s) => ({ src: `icon-${s}.png`, sizes: `${s}x${s}`, type: 'image/png', purpose: 'any maskable' })) }, null, 2),
  ...icons([180, 192, 512]),
  ...Object.fromEntries(Object.entries(ocr).map(([id, p]) => [`ocr/${id}.bin`, nm(p)])),
};
const hash = createHash('sha256');
for (const [name, body] of Object.entries(files)) { writeFileSync(`docs/${name}`, body); hash.update(name).update(body); }
writeFileSync('docs/sw.js', readFileSync('src/sw.js', 'utf8').replace('__VERSION__', hash.digest('hex').slice(0, 12)).replace('__FILES__', JSON.stringify(['./', ...Object.keys(files)])));
writeFileSync('docs/.nojekyll', '');
console.log('Built docs/ and My App.html');
