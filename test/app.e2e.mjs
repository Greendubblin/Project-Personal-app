// Drives the built app in Chrome: photo reading, every section, and opening with the network off.
import { chromium } from 'playwright-core';
import { createServer } from 'node:http';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
const OUT = 'test/out'; mkdirSync(OUT, { recursive: true });
const types = { html: 'text/html', js: 'text/javascript', png: 'image/png', webmanifest: 'application/manifest+json' };
const server = createServer((q, r) => { const p = `docs${q.url.split('?')[0].replace(/^\/app/, '').replace(/\/$/, '/index.html')}`; if (!existsSync(p)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': types[p.split('.').pop()] || 'application/octet-stream' }); r.end(readFileSync(p)); }).listen(0);
const URL_ = `http://localhost:${server.address().port}/app/`;
const browser = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome' });
const ok = (m) => console.log(`ok  ${m}`);

// ---------- timetable pictures ----------
const D = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];
const cell = (t, c = '#fff', span = 1) => `<td rowspan=${span} style="background:${c}">${t}</td>`;
const grid = `<table><tr><th>Time</th>${D.map((d) => `<th>${d}</th>`).join('')}</tr>
<tr><td>8:00 - 9:00</td>${cell('Anatomy<br>Room 204', '#cfe8ff', 2)}${cell('Physiology<br>Room 101', '#ffe3c2')}${cell('')}${cell('Anatomy<br>Room 204', '#cfe8ff', 2)}${cell('Biochemistry<br>Room 305', '#d9f5d0')}</tr>
<tr><td>9:00 - 10:00</td>${cell('Histology<br>Dr. Reyes', '#f7d6e6')}${cell('')}${cell('')}</tr>
<tr><td>10:00 - 12:00</td>${cell('')}${cell('Biochemistry<br>Room 305', '#d9f5d0')}${cell('Histology Lab<br>Lab 3', '#f7d6e6')}${cell('')}${cell('Physiology<br>Room 101', '#ffe3c2')}</tr>
<tr><td>1:00 - 3:00</td>${cell('Clinical Skills', '#eee3ff')}${cell('')}${cell('Ethics', '#fff6bf')}${cell('Dissection Lab', '#cfe8ff')}${cell('')}</tr></table>`;
const gridWant = ['0 08:00-10:00 Anatomy', '0 13:00-15:00 Clinical Skills', '1 08:00-09:00 Physiology', '1 09:00-10:00 Histology', '1 10:00-12:00 Biochemistry', '2 10:00-12:00 Histology Lab', '2 13:00-15:00 Ethics', '3 08:00-10:00 Anatomy', '3 13:00-15:00 Dissection Lab', '4 08:00-09:00 Biochemistry', '4 10:00-12:00 Physiology'];
const sideways = `<table><tr><th>Day</th><th>08:00-10:00</th><th>10:00-12:00</th><th>13:00-15:00</th><th>15:00-17:00</th></tr>${[['Mon', 'Anatomy', '', 'Pathology', ''], ['Tue', '', 'Pharmacology', '', 'Surgery'], ['Wed', 'Microbiology', '', '', 'Pediatrics'], ['Thu', '', 'Anatomy', 'Pathology', '']].map(([d, ...c]) => `<tr><th>${d}</th>${c.map((x) => `<td>${x}</td>`).join('')}</tr>`).join('')}</table>`;
const sidewaysWant = ['0 08:00-10:00 Anatomy', '0 13:00-15:00 Pathology', '1 10:00-12:00 Pharmacology', '1 15:00-17:00 Surgery', '2 08:00-10:00 Microbiology', '2 15:00-17:00 Pediatrics', '3 10:00-12:00 Anatomy', '3 13:00-15:00 Pathology'];
const list = '<div style="font-size:22px;line-height:1.9"><b>Monday</b><br>8:00 AM - 10:00 AM Anatomy<br>1:00 PM - 4:00 PM Histology Lab<br><b>Thursday</b><br>9:00 AM - 11:00 AM Physiology</div>';
const listWant = ['0 08:00-10:00 Anatomy', '0 13:00-16:00 Histology Lab', '3 09:00-11:00 Physiology'];
const bare = grid.replace('<table>', '<table class=bare>').replace(/background:#\w+/g, '');
const pics = [['ruled, coloured, merged cells', grid, gridWant, ''], ['tilted, shadowed, noisy photo', grid, gridWant, 'photo'], ['days down the side', sideways, sidewaysWant, ''], ['plain list', list, listWant, ''], ['small screenshot', grid, gridWant, 'small'], ['no ruled lines', bare, gridWant, 'bare'], ['white text on a dark header', grid.replaceAll('<th>', '<th style="background:#1d3557;color:#fff">'), gridWant, ''], ['dark-mode screenshot', `<div style="filter:invert(1);background:#fff;min-height:640px">${grid}</div>`, gridWant, '']];
const maker = await browser.newPage({ viewport: { width: 1100, height: 640 } });
const files = [];
for (const [name, html, want, mode] of pics) {
  await maker.setContent(`<style>body{margin:0;padding:24px;background:#fff;font:17px Arial}table{border-collapse:collapse;width:100%}td,th{border:2px solid #444;height:62px;text-align:center;padding:4px}th{height:40px}.bare td,.bare th{border:0}</style>${html}`);
  let buf = await maker.screenshot({ type: 'png' });
  if (mode === 'photo' || mode === 'small') {
    buf = Buffer.from(await maker.evaluate(async ({ src, mode }) => {
      const i = new Image(); i.src = src; await i.decode();
      const c = document.createElement('canvas'), k = mode === 'small' ? 0.75 : 1.3; c.width = i.width * k; c.height = i.height * k * (mode === 'photo' ? 1.1 : 1);
      const g = c.getContext('2d'); g.fillStyle = '#8a7a66'; g.fillRect(0, 0, c.width, c.height); g.save(); if (mode === 'photo') { g.translate(c.width / 2, c.height / 2); g.rotate(0.04); g.scale(0.93, 0.93); g.translate(-c.width / 2, -c.height / 2 + 30); }
      g.drawImage(i, 0, 0, i.width * k, i.height * k); g.restore();
      if (mode === 'photo') { const s = g.createLinearGradient(0, 0, c.width, c.height); s.addColorStop(0, '#0000'); s.addColorStop(1, '#0007'); g.fillStyle = s; g.fillRect(0, 0, c.width, c.height); const d = g.getImageData(0, 0, c.width, c.height); for (let j = 0; j < d.data.length; j += 4) { const n = (Math.random() - 0.5) * 26; for (let q = 0; q < 3; q++) d.data[j + q] += n; } g.putImageData(d, 0, 0); }
      return c.toDataURL('image/jpeg', 0.8).split(',')[1];
    }, { src: `data:image/png;base64,${buf.toString('base64')}`, mode }), 'base64');
  }
  files.push({ name, want, file: { name: 'schedule.jpg', mimeType: 'image/jpeg', buffer: buf } });
}

const part = process.argv[2]; // "photos", "app", or both when left out
const errors = [];
if (process.env.SAVE_PICS) files.forEach((f, i) => writeFileSync(`${OUT}/pic${i}.jpg`, f.file.buffer));
const watch = (p) => { p.on('pageerror', (e) => errors.push(e.message)); p.on('console', (m) => m.type() === 'error' && errors.push(m.text())); };
const readRows = async (p) => (await p.$$eval('.rev', (r) => r.map((x) => { const s = x.querySelectorAll('select'), [title, , a, b] = x.querySelectorAll('input:not([type=checkbox])'); return `${s[0].value} ${a.value}-${b.value} ${title.value}`; }))).sort();
if (part !== 'app') {
  const queue = [...files.entries()], bad = [];
  await Promise.all([0, 1, 2].map(async () => {
    const c = await browser.newContext({ viewport: { width: 1360, height: 860 }, offline: true }), p = await c.newPage(); watch(p);
    await p.goto(pathToFileURL('My App.html').href); await p.click('.nav button:has-text("Schedule")');
    for (let next; (next = queue.shift());) {
      const [i, f] = next, t = Date.now();
      await p.click('.head button:has-text("Read a photo")'); await p.setInputFiles('dialog input[type=file]', f.file);
      await p.waitForSelector('.rev, dialog .err:not(:empty)', { timeout: 30000 });
      const got = await readRows(p), hit = f.want.filter((w) => got.includes(w)).length, wrong = got.filter((g) => !f.want.includes(g));
      console.log(`${hit === f.want.length && !wrong.length ? 'ok ' : '-- '} photo: ${f.name}: ${hit}/${f.want.length} right in ${((Date.now() - t) / 1000).toFixed(1)}s`, wrong.length ? wrong : '');
      if (hit !== f.want.length || wrong.length) bad.push(f.name);
      if (i === 1) await p.screenshot({ path: `${OUT}/review.png` });
      await p.keyboard.press('Escape'); await p.waitForSelector('dialog', { state: 'detached' });
    }
  }));
  assert.deepEqual(bad, []); assert.deepEqual(errors, []);
}
if (part === 'photos') { await browser.close(); process.exit(0); }
const ctx = await browser.newContext({ viewport: { width: 1360, height: 860 }, acceptDownloads: true }); ctx.setDefaultTimeout(12000);
const page = await ctx.newPage(); watch(page);
const nav = (n) => page.click(`.nav button:has-text("${n}")`);
const shot = (n, p = page) => p.waitForTimeout(700).then(() => p.screenshot({ path: `${OUT}/${n}.png` }));

await page.goto(URL_);
await page.evaluate(() => navigator.serviceWorker.ready);
await page.waitForFunction(async () => (await caches.keys()).length && (await (await caches.open((await caches.keys())[0])).keys()).length >= 9);
await ctx.setOffline(true); await new Promise((r) => { server.close(r); server.closeAllConnections(); });
await page.reload(); await page.waitForSelector('.quote blockquote .w');
ok('opens with the server gone and the network off');

await nav('Schedule'); await page.click('.head button:has-text("Read a photo")'); await page.setInputFiles('dialog input[type=file]', files[0].file);
await page.waitForSelector('.rev', { timeout: 30000 }); await page.click('dialog .foot .main'); await page.waitForSelector('.ev'); assert.equal(await page.locator('.ev').count(), 11); ok('photo to timetable, offline');
await shot('schedule');

const fill = async (o) => { for (const [k, v] of Object.entries(o)) { const l = page.locator(`dialog [name=${k}]`); if (await l.evaluate((e) => e.tagName) === 'SELECT') await l.selectOption(v); else await l.fill(v); } await page.click('dialog button[type=submit]'); await page.waitForSelector('dialog', { state: 'detached' }); };
const iso = (n) => { const d = new Date(Date.now() + n * 864e5); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
await page.click('.head button:has-text("Add a class")'); await fill({ title: 'Ward duty', kind: 'Clinical', start: '19:00', end: '07:00' }); ok('night duty added');

await nav('Reminders'); await page.click('.head .main');
await page.fill('dialog [name=title]', ''); await page.click('dialog button[type=submit]'); assert.match(await page.textContent('dialog .err'), /Add what/);
await fill({ title: 'Submit case report', date: iso(-1), time: '08:00', repeat: 'daily' });
await page.waitForSelector('.toast:has-text("Submit case report")'); assert.equal(await page.textContent('.badge'), '1');
await page.click('.toast button:has-text("In 10 min")'); await page.waitForSelector('.badge', { state: 'detached' });
await page.check('.item .round'); await page.waitForTimeout(200); assert.match(await page.textContent('.item'), /8:00 AM, every day/); ok('reminder alerts, snoozes and repeats');

await nav('To-do'); for (const t of ['Read Guyton ch. 4', 'Print lab manual', '<img src=x onerror=alert(1)>']) { await page.fill('.quick input', t); await page.keyboard.press('Enter'); await page.waitForSelector(`.item:has-text("${t}")`); }
assert.equal(await page.locator('main img').count(), 0);
await page.check('.item:has-text("Print") .check'); await page.waitForSelector('summary:has-text("Done (1)")');
await page.click('.item:has-text("onerror") .body'); await page.click('dialog .danger'); await page.click('.toast button:has-text("Undo")'); await page.waitForSelector('.item:has-text("onerror")'); ok('to-do add, tick, delete, undo');

const q0 = await page.textContent('blockquote'); await page.click('text=Another one'); assert.notEqual(await page.textContent('blockquote'), q0);
await page.click('text=My quotes'); await page.fill('dialog textarea', 'First quote - Ann Lee\nSecond quote'); await page.click('text=Add quotes'); await page.keyboard.press('Escape');
await page.waitForFunction(() => /First quote|Second quote/.test(document.querySelector('blockquote').textContent));
const q1 = (await page.textContent('blockquote')).trim(); assert.match(q1, /First quote|Second quote/);
await page.evaluate(() => { const real = Date.now; Date.now = () => real() + 600000; }); await page.waitForFunction((q) => document.querySelector('blockquote').textContent.trim() !== q, q1, { timeout: 4000 }); ok('quotes upload and change at the 10-minute mark');
await nav('Today'); await shot('today');

await page.click('.switch button:has-text("Personal")'); await page.click('.head .main'); await fill({ name: 'Hangzhou weekend', place: 'Hangzhou', from: iso(9), to: iso(11) });
await page.click('[aria-label="Add a plan on day 1"]'); await fill({ what: 'Train from Hongqiao', time: '08:30', where: 'Platform 6' });
await page.click('[aria-label="Add a plan on day 2"]'); await fill({ what: 'West Lake walk', time: '10:00' });
await page.fill('.quick input', 'Umbrella'); await page.keyboard.press('Enter'); await page.waitForSelector('.item:has-text("Umbrella")'); await shot('trip'); ok('trip, itinerary and packing list');
await nav('Outfits'); const pic = { name: 'o.jpg', mimeType: 'image/jpeg', buffer: files[0].file.buffer };
for (const [n, o, p] of [['White polo, navy trousers', 'School', 1], ['Scrubs and clogs', 'Clinic', 0], ['Linen shirt', 'Casual', 1]]) { await page.click('.head .main'); if (p) { await page.setInputFiles('dialog input[type=file]', pic); await page.waitForSelector('dialog .photo-in img'); } await fill({ name: n, occasion: o }); }
await page.click('text=Pick for me'); await page.waitForSelector('.outfit.pick'); await shot('outfits'); ok('outfits with photos, and pick for me');
await nav('Prompts'); await page.click('.head .main'); await fill({ title: 'Explain like a tutor', text: 'Explain {topic} step by step.' }); await page.waitForSelector('.prompt'); ok('prompts');

await page.click('.side-end button'); const [dl] = await Promise.all([page.waitForEvent('download'), page.click('dialog button:has-text("Save a backup")')]); const backup = await dl.path();
await page.reload(); await page.waitForSelector('.prompt'); ok('everything is still there after a reload');

// ---------- phone, using the single file with no server ----------
const phone = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, offline: true });
const m = await phone.newPage(); watch(m); await m.goto(pathToFileURL('My App.html').href); await m.waitForSelector('.quote');
await m.click('.side-end button'); await m.setInputFiles('dialog input[accept*=json]', { name: 'b.json', mimeType: 'application/json', buffer: readFileSync(backup) }); await m.waitForSelector('.toast:has-text("items loaded")');
for (const [w, n] of [['School', 'Today'], ['School', 'Schedule'], ['School', 'Reminders'], ['School', 'To-do'], ['Personal', 'Travel'], ['Personal', 'Outfits'], ['Personal', 'Prompts']]) { await m.click(`.switch button:has-text("${w}")`); await m.click(`.nav button:has-text("${n}")`); await shot(`phone-${n.toLowerCase()}`, m); assert.ok(await m.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${n} scrolls sideways`); }
await m.click('.switch button:has-text("School")'); await m.click('.nav button:has-text("Schedule")'); await m.click('.head button:has-text("Read a photo")'); await m.setInputFiles('dialog input[type=file]', files[0].file); await m.waitForSelector('.rev', { timeout: 30000 }); await shot('phone-review', m); assert.equal(await m.locator('.rev').count(), 11); assert.ok(await m.evaluate(() => { const d = document.querySelector('dialog'); return d.scrollWidth <= d.clientWidth && [...d.querySelectorAll('.rev input:not([type=checkbox]),.rev select')].every((e) => e.offsetWidth > 90); }), 'review form is squashed');
ok('phone size: backup loads, no sideways scrolling, photo reading works in the single file');
assert.deepEqual(errors, []); ok('no errors in the console');
await browser.close();
