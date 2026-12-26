import * as L from './lib.js';
import * as db from './db.js';

// ---------- small helpers ----------
const $ = (s, el = document) => el.querySelector(s);
function h(tag, props = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'value' || k === 'checked') el[k] = v;
    else if (k === 'vars') for (const [n, x] of Object.entries(v)) el.style.setProperty(n, x);
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...kids.flat(Infinity).filter((x) => x != null && x !== false));
  return el;
}
const ICONS = {
  today: 'M4 12a8 8 0 1 0 16 0 8 8 0 0 0-16 0M12 8v4l3 2', schedule: 'M4 6h16v14H4zM4 10h16M9 3v4M15 3v4', bell: 'M6 16V11a6 6 0 0 1 12 0v5l2 2H4zM10 21h4',
  todo: 'M4 6l2 2 3-3M4 16l2 2 3-3M13 7h7M13 17h7', travel: 'M3 13l18-8-6 16-3-7z', outfit: 'M9 4l-6 4 2 4 2-1v9h10v-9l2 1 2-4-6-4a3 3 0 0 1-6 0z',
  prompt: 'M4 5h16v11H10l-5 4v-4H4z', gear: 'M4 7h9M17 7h3M4 17h3M11 17h9M13 7a2 2 0 1 0 4 0 2 2 0 0 0-4 0M7 17a2 2 0 1 0 4 0 2 2 0 0 0-4 0',
  plus: 'M12 5v14M5 12h14', camera: 'M4 8h4l2-3h4l2 3h4v11H4zM9 13a3 3 0 1 0 6 0 3 3 0 0 0-6 0', left: 'M15 5l-7 7 7 7', right: 'M9 5l7 7-7 7',
  x: 'M6 6l12 12M18 6L6 18', star: 'M12 4l2.5 5 5.5.8-4 3.9 1 5.5-5-2.6-5 2.6 1-5.5-4-3.9 5.5-.8z', shuffle: 'M4 7h3l9 10h4M4 17h3l3-3.4M13 9.6L16 7h4M18 5l2 2-2 2M18 15l2 2-2 2',
};
const icon = (n) => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); const p = document.createElementNS(s.namespaceURI, 'path'); p.setAttribute('d', ICONS[n]); s.append(p); return s; };
const btn = (label, onclick, { cls = '', ic, ...rest } = {}) => h('button', { type: 'button', class: `btn ${cls}`, onclick, ...rest }, ic && icon(ic), label);
const iconBtn = (ic, label, onclick, rest = {}) => h('button', { type: 'button', class: 'icon-btn', 'aria-label': label, title: label, onclick, ...rest }, icon(ic));

const today = () => L.isoDate(new Date());
const fmt = (iso, o = { weekday: 'short', day: 'numeric', month: 'short' }) => L.fromIso(iso).toLocaleDateString('en-GB', o);
const nice = (iso) => { const n = L.daysBetween(today(), iso); return n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : n === -1 ? 'Yesterday' : fmt(iso); };
const time12 = (t) => { const m = L.toMin(t); return `${Math.floor(m / 60) % 12 || 12}:${String(m % 60).padStart(2, '0')} ${m < 720 ? 'AM' : 'PM'}`; };
const narrow = matchMedia('(max-width:760px)');

// ---------- data ----------
const data = new Map();
const all = (col) => [...data.values()].filter((r) => r.col === col);
const newId = () => crypto.randomUUID?.() || `${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`;
const failed = () => toast('That could not be saved on this device. Storage may be full, or this window may be private.');
const make = (col, item) => ({ id: newId(), created: Date.now(), ...item, col });
async function save(...items) {
  try { await db.putMany(items); } catch { failed(); return false; }
  items.forEach((i) => data.set(i.id, i));
  render();
  return true;
}
async function del(item, label) {
  try { await db.remove(item.id); } catch { return failed(); }
  data.delete(item.id); render();
  toast(`${label} deleted.`, [['Undo', () => save(item)]]);
}
const setting = (id, fallback) => data.get(`set-${id}`)?.value ?? fallback;
const setSetting = async (id, value) => { const r = { id: `set-${id}`, col: 'settings', value }; data.set(r.id, r); await db.putMany([r]).catch(() => {}); };

// ---------- messages, dialogs and forms ----------
function toast(text, actions = [], keep = false) {
  const el = h('div', { class: 'toast' }, h('p', {}, text));
  for (const [label, fn] of actions) el.append(h('button', { type: 'button', onclick: () => { el.remove(); fn(); } }, label));
  $('#toasts').append(el);
  if (!keep) setTimeout(() => el.remove(), 7000);
  return el;
}
function dialog(title, body, { wide } = {}) {
  const d = h('dialog', { class: wide ? 'wide' : '', 'aria-label': title });
  const box = h('div', { class: 'form' }, h('div', { class: 'dayhead' }, h('h2', {}, title), iconBtn('x', 'Close', () => d.close())), body);
  d.append(box);
  d.addEventListener('close', () => d.remove());
  document.body.append(d); d.showModal();
  return d;
}

async function shrink(file, max = 1000) {
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = h('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(bmp, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.82);
}

// fields: [{k, label, type, options, required, full, show(values)}]
function form(title, fields, values, onsave, { ondelete, check } = {}) {
  const v = { ...values }, wrap = h('div', { class: 'fields' }), err = h('p', { class: 'err', role: 'alert' });
  const rows = fields.map((f) => {
    let input;
    if (f.type === 'select') { input = h('select', { name: f.k }, f.options.map(([val, l]) => h('option', { value: val }, l))); input.value = v[f.k] ?? f.options[0][0]; v[f.k] = input.value; } else if (f.type === 'textarea') input = h('textarea', { name: f.k, value: v[f.k] ?? '', placeholder: f.hint });
    else if (f.type === 'photo') {
      const show = h('div', { class: 'photo-in' });
      const draw = () => show.replaceChildren(...[v[f.k] && h('img', { src: v[f.k], alt: 'Chosen photo' }), pick, v[f.k] && btn('Remove', () => { v[f.k] = ''; draw(); })].filter(Boolean));
      const pick = h('input', { type: 'file', accept: 'image/*', name: f.k, onchange: async (e) => { const file = e.target.files[0]; if (!file) return; try { v[f.k] = await shrink(file); err.textContent = ''; draw(); } catch { err.textContent = 'That picture could not be opened. Try a JPG or PNG.'; } } });
      draw();
      const row = h('div', { class: 'f full' }, h('span', {}, f.label), show);
      wrap.append(row); return { f, row };
    } else input = h('input', { type: f.type || 'text', name: f.k, value: v[f.k] ?? '', placeholder: f.hint, list: f.list && `list-${f.k}` });
    input.addEventListener('input', () => { v[f.k] = input.value; sync(); });
    const row = h('label', { class: `f ${f.full || f.type === 'textarea' ? 'full' : ''}` }, f.label, input, f.list && h('datalist', { id: `list-${f.k}` }, f.list.map((x) => h('option', { value: x }))));
    wrap.append(row);
    return { f, row, input };
  });
  const sync = () => rows.forEach(({ f, row }) => { row.hidden = f.show ? !f.show(v) : false; row.style.display = row.hidden ? 'none' : ''; });
  sync();
  const el = h('form', { class: 'stack', novalidate: true, onsubmit: async (e) => {
    e.preventDefault();
    const missing = rows.find(({ f, row }) => f.required && !row.hidden && !String(v[f.k] ?? '').trim());
    const problem = missing ? `Add ${missing.f.need || missing.f.label.toLowerCase()}.` : check?.(v);
    if (problem) { err.textContent = problem; missing?.input?.focus(); return; }
    for (const k in v) if (typeof v[k] === 'string') v[k] = v[k].trim();
    if (await onsave(v) !== false) d.close();
  } }, wrap, err, h('div', { class: 'foot' }, ondelete && btn('Delete', () => { d.close(); ondelete(); }, { cls: 'danger' }), h('button', { class: 'btn main', type: 'submit' }, 'Save')));
  const d = dialog(title, el);
  if (!narrow.matches) rows.find((r) => r.input)?.input.focus();
}

// ---------- quotes ----------
// Shown until the first personal quote is added.
const STARTERS = ['One page at a time still finishes the book.', 'You are learning this for someone who will need it.', 'Rest is part of the training.', 'Review it today, thank yourself at the exam.', 'Slow progress is still progress.', 'Every expert once had to look it up.'].map((text, i) => ({ id: `starter-${i}`, text, author: '' }));
const quotePool = () => { const q = all('quotes'); return q.length ? q : STARTERS; };
let quote = null, slot = null;
function rollQuote(force) {
  const s = L.quoteSlot(Date.now()), pool = quotePool();
  if (!force && s === slot && pool.some((q) => q.id === quote?.id)) return;
  quote = L.pickQuote(pool, quote?.id); slot = s;
  const q = $('.quote blockquote');
  if (q) fillQuote();
}
function fillQuote() {
  const b = $('.quote blockquote'); b.className = quote.text.length > 130 ? 'long' : '';
  b.replaceChildren(...quote.text.split(/\s+/).flatMap((w, i) => [h('span', { class: 'w', style: `animation-delay:${Math.min(i * 35, 900)}ms` }, w), ' ']));
  $('.quote cite').textContent = quote.author || '';
}
function tickQuote() {
  rollQuote();
  const bar = $('.quote-bar i');
  if (!bar) return;
  const left = L.QUOTE_MS - (Date.now() % L.QUOTE_MS);
  bar.style.transform = `scaleX(${1 - left / L.QUOTE_MS})`;
}
const quoteCard = () => h('aside', { class: 'rail', 'aria-label': 'Motivational quote' }, h('div', { class: 'quote' }, h('blockquote'), h('cite', { class: 'small' }), h('div', { class: 'quote-bar', title: 'Time until the next quote' }, h('i')), h('div', { class: 'quote-foot' }, h('button', { type: 'button', onclick: () => rollQuote(true) }, 'Another one'), h('button', { type: 'button', onclick: manageQuotes }, 'My quotes'))));
function manageQuotes() {
  const list = h('div', { class: 'tight' }), box = h('textarea', { 'aria-label': 'New quotes', placeholder: 'One quote per line. Add the author after a dash:\nKeep going - Someone' });
  const draw = () => list.replaceChildren(...(all('quotes').length ? all('quotes').map((q) => h('div', { class: 'item' }, h('div', { class: 'body' }, q.text, q.author && h('div', { class: 'small soft' }, q.author)), iconBtn('x', 'Delete quote', async () => { await del(q, 'Quote'); draw(); }))) : [h('p', { class: 'soft' }, 'You are seeing the starter quotes. They disappear once you add your own.')]));
  const add = async (text) => {
    const have = new Set(all('quotes').map((q) => q.text)), found = L.parseQuotes(text).filter((q) => !have.has(q.text) && have.add(q.text));
    if (found.length && await save(...found.map((q) => make('quotes', q)))) { box.value = ''; rollQuote(); toast(`${found.length} ${found.length === 1 ? 'quote' : 'quotes'} added.`); }
    draw();
  };
  const file = h('input', { type: 'file', accept: '.txt,text/plain', class: 'sr', tabindex: -1, 'aria-label': 'Quotes text file', onchange: async (e) => { if (e.target.files[0]) await add(await e.target.files[0].text()); e.target.value = ''; } });
  draw();
  dialog('My quotes', h('div', { class: 'stack' }, h('p', { class: 'soft' }, 'A random one appears every 10 minutes.'), box, h('div', { class: 'row' }, btn('Add quotes', () => add(box.value), { cls: 'main' }), btn('Upload a text file', () => file.click()), file), list));
}

// ---------- schedule ----------
let week = L.weekStart(today());
const subjects = () => [...new Set([...all('events').map((e) => e.title), ...all('todos').map((t) => t.subject)].filter(Boolean))].sort();
function editEvent(ev, preset = {}) {
  const fields = [
    { k: 'title', label: 'Class or activity', required: true, need: 'a class or activity', full: true, list: subjects() },
    { k: 'kind', label: 'Type', type: 'select', options: L.KINDS.map((k) => [k, k]) },
    { k: 'repeat', label: 'Repeats', type: 'select', options: [['weekly', 'Every week'], ['once', 'Just once']] },
    { k: 'day', label: 'Day', type: 'select', options: L.DAYS.map((d, i) => [String(i), d]), show: (v) => v.repeat === 'weekly' },
    { k: 'until', label: 'Last date (optional)', type: 'date', show: (v) => v.repeat === 'weekly' },
    { k: 'date', label: 'Date', type: 'date', required: true, need: 'a date', show: (v) => v.repeat === 'once', full: true },
    { k: 'start', label: 'Starts', type: 'time', required: true, need: 'a start time' }, { k: 'end', label: 'Ends', type: 'time', required: true, need: 'an end time' },
    { k: 'location', label: 'Place', full: true }, { k: 'notes', label: 'Notes', type: 'textarea' },
  ];
  const base = ev ? { ...ev, day: String(ev.day ?? L.weekday(ev.date || today())), date: ev.date || today() } : { repeat: 'weekly', kind: 'Lecture', day: String(L.weekday(today())), date: today(), start: '08:00', end: '09:00', ...preset };
  form(ev ? 'Edit class' : 'Add a class', fields, base, (v) => save(ev ? { ...ev, ...v } : make('events', v)), { ondelete: ev && (() => del(ev, 'Class')), check: (v) => v.start === v.end && 'The start and end times are the same.' });
}
const range = (e) => `${time12(e.start)} to ${time12(e.end)}`;
const slotRow = (seg, iso) => {
  const now = new Date(), m = now.getHours() * 60 + now.getMinutes(), isToday = iso === today(), live = isToday && seg.s <= m && m < seg.e;
  return h('button', { type: 'button', class: `slot ${seg.ev.kind} ${isToday && seg.e <= m ? 'past' : ''}`, onclick: () => editEvent(seg.ev) },
    h('span', { class: 'num small' }, h('b', {}, time12(seg.ev.start)), time12(seg.ev.end)), h('span', {}, h('b', {}, seg.ev.title, live && [' ', h('span', { class: 'tag now' }, 'Now')]), h('span', { class: 'small' }, [seg.ev.kind, seg.ev.location, seg.continued && 'from last night'].filter(Boolean).join(', '))));
};
function weekGrid() {
  const days = [...Array(7)].map((_, i) => L.addDays(week, i)), segs = days.map((d) => L.layoutLanes(L.segmentsOn(all('events'), d))), flat = segs.flat();
  const h0 = Math.min(8, ...flat.map((s) => Math.floor(s.s / 60))), h1 = Math.max(17, ...flat.map((s) => Math.ceil(s.e / 60))), n = h1 - h0;
  const now = new Date(), nowH = now.getHours() + now.getMinutes() / 60;
  return h('div', { class: 'week', tabindex: 0, 'aria-label': 'Week timetable' }, h('div', { class: 'week-grid', vars: { '--n': n } },
    h('div', { class: 'wh' }), days.map((d, i) => h('div', { class: `wh ${d === today() ? 'is-today' : ''}` }, L.DAYS[i].slice(0, 3), h('b', {}, String(L.fromIso(d).getDate())))),
    h('div', { class: 'hours' }, [...Array(n)].map((_, i) => h('span', { class: 'num', style: `top:${i * 58}px` }, `${(h0 + i) % 12 || 12} ${h0 + i < 12 ? 'AM' : 'PM'}`))),
    days.map((d, i) => h('div', { class: 'day' }, segs[i].map((s) => h('button', { type: 'button', class: `ev ${s.ev.kind}`, title: `${s.ev.title}, ${range(s.ev)}`, onclick: () => editEvent(s.ev), style: `top:${(s.s / 60 - h0) * 58}px;height:${Math.max(22, ((s.e - s.s) / 60) * 58 - 1)}px;left:${(s.lane / s.lanes) * 100}%;width:${100 / s.lanes}%` }, h('b', {}, s.ev.title), h('span', { class: 'num' }, time12(s.ev.start)), s.ev.location && h('span', {}, s.ev.location))),
      d === today() && nowH >= h0 && nowH <= h1 && h('div', { class: 'now', style: `top:${(nowH - h0) * 58}px` })))));
}
function agenda() {
  return h('div', { class: 'stack' }, [...Array(7)].map((_, i) => L.addDays(week, i)).map((d) => { const s = L.segmentsOn(all('events'), d); return h('section', { class: 'tight' }, h('h2', {}, d === today() ? `Today, ${fmt(d)}` : fmt(d)), s.length ? s.map((x) => slotRow(x, d)) : h('p', { class: 'soft small' }, 'Nothing scheduled')); }));
}
function pageSchedule() {
  const has = all('events').length;
  return [head('Schedule', btn('Read a photo', importPhoto, { ic: 'camera' }), btn('Add a class', () => editEvent(), { cls: 'main', ic: 'plus' })),
    h('div', { class: 'row', style: 'margin-bottom:14px' }, iconBtn('left', 'Previous week', () => { week = L.addDays(week, -7); render(); }), h('h2', { class: 'num' }, `${fmt(week, { day: 'numeric', month: 'short' })} to ${fmt(L.addDays(week, 6), { day: 'numeric', month: 'short', year: 'numeric' })}`), iconBtn('right', 'Next week', () => { week = L.addDays(week, 7); render(); }), week !== L.weekStart(today()) && btn('This week', () => { week = L.weekStart(today()); render(); })),
    has ? (narrow.matches ? agenda() : weekGrid()) : empty('Your timetable is empty', 'Upload a photo or screenshot of your schedule and it will be read into the week for you to check. You can also add classes by hand.', btn('Read a photo', importPhoto, { cls: 'main', ic: 'camera' }))];
}

function importPhoto() {
  let shotUrl;
  const body = h('div', { class: 'stack' }), d = dialog('Read a schedule', body, { wide: true });
  d.addEventListener('close', () => shotUrl && URL.revokeObjectURL(shotUrl));
  const start = (message) => {
    const input = h('input', { type: 'file', accept: 'image/*', class: 'sr', 'aria-label': 'Schedule photo', onchange: (e) => e.target.files[0] && read(e.target.files[0]) });
    const text = h('textarea', { 'aria-label': 'Schedule text', placeholder: 'Mon 8:00-10:00 Anatomy, Room 204\nTue 1:00-4:00 PM Histology Lab' });
    const drop = h('div', { class: 'drop', ondragover: (e) => { e.preventDefault(); drop.classList.add('over'); }, ondragleave: () => drop.classList.remove('over'), ondrop: (e) => { e.preventDefault(); drop.classList.remove('over'); const f = e.dataTransfer.files[0]; if (f) read(f); } },
      h('p', {}, h('b', {}, 'Drop a photo or screenshot here')), h('p', { class: 'soft small' }, 'Screenshots work best. For a paper timetable, shoot it flat and straight in good light. It reads printed English, not handwriting.'), btn('Choose a picture', () => input.click(), { cls: 'main', ic: 'camera' }), input);
    body.replaceChildren(...[message && h('p', { class: 'err', role: 'alert' }, message), drop, h('details', {}, h('summary', {}, 'Paste it as text instead'), h('div', { class: 'tight', style: 'margin-top:10px' }, text, h('div', {}, btn('Read text', () => { const items = L.parseList(text.value).filter((x) => x.title); if (items.length) review(items); else toast('No classes found. Each line needs a time range, like 8:00-10:00.'); }))))].filter(Boolean));
  };
  async function read(file) {
    const bar = h('i', { style: 'width:4%' });
    body.replaceChildren(h('div', { class: 'drop' }, h('p', { role: 'status' }, h('b', {}, 'Reading your schedule')), h('div', { class: 'bar' }, bar), h('p', { class: 'soft small' }, 'The picture stays on this device.')));
    try {
      if (shotUrl) URL.revokeObjectURL(shotUrl);
      shotUrl = URL.createObjectURL(file);
      const { readTimetable } = await import('./ocr.js');
      const { items } = await readTimetable(file, (p) => { bar.style.width = `${10 + p * 90}%`; });
      if (!d.open) return;
      if (items.length) review(items); else start('No classes could be read from that picture. Try a sharper or straighter one, cropped to the timetable, or paste the text below.');
    } catch (e) {
      console.error(e);
      if (d.open) start(/tall|downloading/.test(e.message) ? e.message : 'That picture could not be read. Try a JPG or PNG screenshot.');
    }
  }
  function review(items) {
    const rows = items.map((it) => ({ on: true, ...it, kind: it.kind || 'Lecture' }));
    const until = h('input', { type: 'date' }), replace = h('input', { type: 'checkbox', class: 'check' }), add = btn('', commit, { cls: 'main' }), err = h('p', { class: 'err', role: 'alert' });
    const count = () => { const n = rows.filter((r) => r.on).length; add.textContent = `Add ${n} ${n === 1 ? 'class' : 'classes'}`; add.disabled = !n; };
    const field = (r, k, label, props = {}) => h('input', { 'aria-label': label, value: r[k] || '', placeholder: label, ...props, oninput: (e) => { r[k] = e.target.value; } });
    const list = h('div', { class: 'tight' }, rows.map((r) => {
      const el = h('div', { class: `rev ${r.unsure ? 'unsure' : ''}` });
      const day = h('select', { 'aria-label': 'Day', onchange: (e) => { r.day = e.target.value; } }, L.DAYS.map((x, i) => h('option', { value: i }, x))); day.value = r.day;
      const kind = h('select', { 'aria-label': 'Type', onchange: (e) => { r.kind = e.target.value; } }, L.KINDS.map((x) => h('option', { value: x }, x))); kind.value = r.kind;
      const title = field(r, 'title', 'Class'); title.classList.add('wide2'); day.className = 'day-in';
      el.append(h('input', { type: 'checkbox', class: 'check', checked: true, 'aria-label': `Include ${r.title}`, onchange: (e) => { r.on = e.target.checked; el.classList.toggle('off', !r.on); count(); } }), title,
        r.repeat === 'once' ? field(r, 'date', 'Date', { type: 'date', class: 'day-in' }) : day, kind, h('span'), field(r, 'location', 'Place', { class: 'place' }), field(r, 'start', 'Starts', { type: 'time', class: 'from-in' }), field(r, 'end', 'Ends', { type: 'time' }));
      return el;
    }));
    count();
    async function commit() {
      const chosen = rows.filter((r) => r.on), bad = chosen.find((r) => !r.title?.trim() || !r.start || !r.end || r.start === r.end || (r.repeat === 'once' && !r.date));
      if (bad) { err.textContent = `Check "${bad.title || 'the class with no name'}": it needs a name, a day and two different times.`; return; }
      const old = replace.checked ? all('events') : [];
      const ok = await save(...chosen.map(({ on, unsure, ...r }) => make('events', { ...r, title: r.title.trim(), day: r.day == null ? undefined : String(r.day), until: r.repeat === 'weekly' ? until.value : '' })));
      if (!ok) return;
      for (const o of old) { await db.remove(o.id); data.delete(o.id); }
      const once = chosen.find((r) => r.repeat === 'once'); if (once && chosen.every((r) => r.repeat === 'once')) week = L.weekStart(once.date);
      d.close(); view.school = 'schedule'; render();
      toast(`${chosen.length} ${chosen.length === 1 ? 'class' : 'classes'} added.`, old.length ? [['Bring back old ones', () => save(...old)]] : []);
    }
    const unsure = rows.filter((r) => r.unsure).length;
    body.replaceChildren(h('p', {}, `Found ${rows.length} ${rows.length === 1 ? 'class' : 'classes'}. Check them against the picture before adding.`, unsure > 0 && ` The ${unsure} outlined in yellow ${unsure === 1 ? 'was' : 'were'} hard to read.`),
      h('div', { class: shotUrl ? 'review' : '' }, shotUrl && h('div', { class: 'shot' }, h('img', { src: shotUrl, alt: 'Your schedule picture' })), list),
      h('div', { class: 'fields' }, h('label', { class: 'f' }, 'Last date for weekly classes (optional)', until), all('events').length > 0 && h('label', { class: 'row', style: 'align-self:end;min-height:42px' }, replace, 'Replace my current schedule')), err,
      h('div', { class: 'foot' }, btn('Try another picture', () => start()), add));
  }
  start();
}

// ---------- reminders ----------
function editReminder(r) {
  const t = new Date(Date.now() + 36e5); t.setMinutes(0);
  form(r ? 'Edit reminder' : 'Add a reminder', [{ k: 'title', label: 'Remind me to', required: true, need: 'what to remind you about', full: true }, { k: 'date', label: 'Date', type: 'date', required: true, need: 'a date' }, { k: 'time', label: 'Time', type: 'time', required: true, need: 'a time' }, { k: 'repeat', label: 'Repeats', type: 'select', options: [['none', 'Never'], ['daily', 'Every day'], ['weekly', 'Every week']], full: true }],
    r || { date: L.isoDate(t), time: L.toHHMM(t.getHours() * 60), repeat: 'none' }, (v) => { askNotify(); const item = r ? { ...r, ...v } : make('reminders', v); if (r && (r.date !== v.date || r.time !== v.time)) { delete item.base; item.done = false; } return save(item); }, { ondelete: r && (() => { alerts.get(r.id)?.remove(); del(r, 'Reminder'); }) });
}
const askNotify = () => { if ('Notification' in window && Notification.permission === 'default') Notification.requestPermission()?.catch?.(() => {}); };
const finish = async (r) => { alerts.get(r.id)?.remove(); await save(L.completeReminder(r, new Date())); };
const reminderRow = (r) => { const late = L.isDue(r, new Date()); return h('div', { class: `item ${r.done ? 'done' : ''}` }, h('input', { type: 'checkbox', class: 'check round', checked: !!r.done, 'aria-label': `Done: ${r.title}`, onchange: () => (r.done ? save({ ...r, done: false }) : finish(r)) }), h('button', { type: 'button', class: 'body', onclick: () => editReminder(r) }, h('b', {}, r.title), h('div', { class: 'small soft num' }, `${nice(r.date)}, ${time12(r.time)}`, r.repeat === 'daily' ? ', every day' : r.repeat === 'weekly' ? ', every week' : '')), late && h('span', { class: 'tag late' }, 'Due')); };
const byWhen = (a, b) => `${a.date}${a.time}`.localeCompare(`${b.date}${b.time}`);
function pageReminders() {
  const open = all('reminders').filter((r) => !r.done).sort(byWhen), done = all('reminders').filter((r) => r.done).sort(byWhen).reverse();
  return [head('Reminders', btn('Add a reminder', () => editReminder(), { cls: 'main', ic: 'plus' })), h('p', { class: 'soft small', style: 'margin-bottom:16px' }, 'Reminders pop up while the app is open. Anything missed appears as soon as you open it again.'),
    open.length || done.length ? h('div', { class: 'stack' }, h('div', { class: 'tight' }, open.map(reminderRow)), done.length > 0 && h('details', {}, h('summary', {}, `Done (${done.length})`), h('div', { class: 'tight', style: 'margin-top:10px' }, done.map(reminderRow)))) : empty('No reminders yet', 'Add one for an exam, a deadline or anything you do not want to carry in your head.')];
}
const alerts = new Map(), fired = new Set();
function chime() { try { const a = new AudioContext(); [660, 880].forEach((f, i) => { const o = a.createOscillator(), g = a.createGain(), t = a.currentTime + i * 0.18; o.frequency.value = f; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.15, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.5); o.connect(g).connect(a.destination); o.start(t); o.stop(t + 0.55); }); setTimeout(() => a.close(), 1500); } catch { /* sound is optional */ } }
async function notify(r) {
  if (!('Notification' in window) || Notification.permission !== 'granted') return;
  try { const reg = await navigator.serviceWorker?.getRegistration?.(); if (reg) await reg.showNotification(r.title, { body: time12(r.time), tag: r.id }); else new Notification(r.title, { body: time12(r.time), tag: r.id }); } catch { /* the in-app alert still shows */ }
}
function checkReminders() {
  let rang = false;
  for (const r of all('reminders')) {
    const key = `${r.id}${r.date}${r.time}`;
    if (!L.isDue(r, new Date()) || fired.has(key)) continue;
    fired.add(key); rang = true; alerts.get(r.id)?.remove(); notify(r);
    alerts.set(r.id, toast(`${r.title} (${nice(r.date)}, ${time12(r.time)})`, [['Done', () => data.has(r.id) && finish(data.get(r.id))], ['In 10 min', () => data.has(r.id) && save(L.snoozeReminder(data.get(r.id), new Date()))]], true));
  }
  if (rang) { chime(); render(); }
}

// ---------- to-do ----------
function editTodo(t) { form('Edit task', [{ k: 'title', label: 'Task', required: true, need: 'a task', full: true }, { k: 'due', label: 'Due (optional)', type: 'date' }, { k: 'subject', label: 'Subject (optional)', list: subjects() }, { k: 'notes', label: 'Notes', type: 'textarea' }], t, (v) => save({ ...t, ...v }), { ondelete: () => del(t, 'Task') }); }
const todoRow = (t) => h('div', { class: `item ${t.done ? 'done' : ''}` }, h('input', { type: 'checkbox', class: 'check', checked: !!t.done, 'aria-label': `Done: ${t.title}`, onchange: (e) => { e.target.closest('.item').classList.toggle('done'); setTimeout(() => save({ ...t, done: !t.done, doneAt: Date.now() }), 380); } }), h('button', { type: 'button', class: 'body', onclick: () => editTodo(t) }, h('b', {}, t.title), (t.due || t.subject) && h('div', { class: 'small soft' }, [t.due && `Due ${nice(t.due)}`, t.subject].filter(Boolean).join(', '))), !t.done && t.due && t.due < today() && h('span', { class: 'tag late' }, 'Late'));
const quickAdd = (label, fn) => h('form', { class: 'quick', onsubmit: async (e) => { e.preventDefault(); const i = $('input', e.target), v = i.value.trim(); if (!v) return i.focus(); if (await fn(v)) $(`.quick input[aria-label="${label}"]`)?.focus(); } }, h('input', { 'aria-label': label, placeholder: label, autocomplete: 'off' }), h('button', { class: 'btn main', type: 'submit' }, 'Add'));
const openTodos = () => all('todos').filter((t) => !t.done).sort((a, b) => (a.due || '9').localeCompare(b.due || '9') || a.created - b.created);
function pageTodo() {
  const open = openTodos(), done = all('todos').filter((t) => t.done).sort((a, b) => b.doneAt - a.doneAt);
  return [head('To-do'), quickAdd('Add a task', (title) => save(make('todos', { title }))), open.length ? h('div', { class: 'tight' }, open.map(todoRow)) : h('p', { class: 'soft' }, done.length ? 'All done.' : 'Type a task and press Enter. Tap it afterwards to add a due date or subject.'), done.length > 0 && h('details', { style: 'margin-top:22px' }, h('summary', {}, `Done (${done.length})`), h('div', { class: 'tight', style: 'margin-top:10px' }, done.map(todoRow)))];
}

// ---------- today ----------
function pageToday() {
  const d = today(), segs = L.segmentsOn(all('events'), d), now = new Date();
  const rem = all('reminders').filter((r) => !r.done && r.date <= d).sort(byWhen), todos = openTodos().slice(0, 6);
  const next = segs.find((s) => s.s > now.getHours() * 60 + now.getMinutes());
  return [head(fmt(d, { weekday: 'long', day: 'numeric', month: 'long' })), h('div', { class: 'today' },
    h('section', { class: 'panel tight' }, h('h2', {}, 'Classes'), next && h('p', { class: 'soft' }, `Next: ${next.ev.title} at ${time12(next.ev.start)}`), segs.length ? segs.map((s) => slotRow(s, d)) : h('p', { class: 'soft' }, all('events').length ? 'No classes today.' : 'No schedule yet.'), !all('events').length && h('div', {}, btn('Read a schedule photo', importPhoto, { ic: 'camera' }))),
    h('div', { class: 'stack' }, h('section', { class: 'tight' }, h('div', { class: 'dayhead' }, h('h2', {}, 'Reminders'), iconBtn('plus', 'Add a reminder', () => editReminder())), rem.length ? rem.map(reminderRow) : h('p', { class: 'soft' }, 'Nothing due today.')),
      h('section', { class: 'tight' }, h('h2', {}, 'To-do'), quickAdd('Add a task', (title) => save(make('todos', { title }))), todos.map(todoRow))))];
}

// ---------- travel ----------
let tripId = null;
const tripFields = [{ k: 'name', label: 'Trip name', required: true, need: 'a trip name', full: true }, { k: 'place', label: 'Destination', full: true }, { k: 'from', label: 'First day', type: 'date', required: true, need: 'the first day' }, { k: 'to', label: 'Last day', type: 'date', required: true, need: 'the last day' }, { k: 'notes', label: 'Notes', type: 'textarea', hint: 'Bookings, addresses, contacts' }];
const editTrip = (t) => form(t ? 'Edit trip' : 'Plan a trip', tripFields, t || { from: today(), to: L.addDays(today(), 2) }, async (v) => { const item = t ? { ...t, ...v } : make('trips', { ...v, stops: [], packing: [] }); const ok = await save(item); if (ok && !t) { tripId = item.id; render(); } return ok; }, { ondelete: t && (() => { tripId = null; del(t, 'Trip'); }), check: (v) => (v.to < v.from ? 'The last day is before the first day.' : L.daysBetween(v.from, v.to) > 120 && 'Trips can be up to 120 days long.') });
const span = (t) => (t.from === t.to ? fmt(t.from, { day: 'numeric', month: 'short', year: 'numeric' }) : `${fmt(t.from, { day: 'numeric', month: 'short' })} to ${fmt(t.to, { day: 'numeric', month: 'short', year: 'numeric' })}`);
const countdown = (t) => { const n = L.daysBetween(today(), t.from); return t.to < today() ? 'Been there' : n <= 0 ? 'Now' : n === 1 ? 'Tomorrow' : `${n} days`; };
function editStop(t, s, date) { form(s ? 'Edit plan' : 'Add a plan', [{ k: 'what', label: 'What', required: true, need: 'a plan', full: true }, { k: 'date', label: 'Day', type: 'date', required: true, need: 'a day' }, { k: 'time', label: 'Time (optional)', type: 'time' }, { k: 'where', label: 'Where', full: true }, { k: 'notes', label: 'Notes', type: 'textarea', hint: 'Booking number, cost, how to get there' }], s || { date }, (v) => save({ ...t, stops: s ? t.stops.map((x) => (x.id === s.id ? { ...s, ...v } : x)) : [...t.stops, { id: newId(), ...v }] }), { ondelete: s && (() => save({ ...t, stops: t.stops.filter((x) => x.id !== s.id) })), check: (v) => (v.date < t.from || v.date > t.to) && `Pick a day within the trip, ${span(t)}.` }); }
function pageTravel() {
  const t = data.get(tripId);
  if (!t) {
    const trips = all('trips').sort((a, b) => (a.to < today()) - (b.to < today()) || a.from.localeCompare(b.from));
    return [head('Travel', btn('Plan a trip', () => editTrip(), { cls: 'main', ic: 'plus' })), trips.length ? h('div', { class: 'cards trips' }, trips.map((x) => h('button', { type: 'button', class: 'trip', onclick: () => { tripId = x.id; render(true); } }, h('span', { class: 'count' }, countdown(x)), h('h2', {}, x.name), h('span', { class: 'soft' }, x.place), h('span', { class: 'small num' }, span(x))))) : empty('Where to first?', 'Plan a trip to get a day-by-day itinerary and a packing list.')];
  }
  const days = [...Array(L.daysBetween(t.from, t.to) + 1)].map((_, i) => L.addDays(t.from, i));
  const outside = t.stops.filter((s) => s.date < t.from || s.date > t.to);
  const row = (s) => h('div', { class: 'stop' }, h('span', { class: 'small num soft' }, s.time ? time12(s.time) : ''), h('button', { type: 'button', class: 'body', onclick: () => editStop(t, s) }, h('b', {}, s.what), (s.where || s.notes) && h('div', { class: 'small soft' }, [s.where, s.notes].filter(Boolean).join('. '))));
  return [h('div', {}, btn('All trips', () => { tripId = null; render(true); }, { ic: 'left' })), h('div', { class: 'head', style: 'margin-top:16px' }, h('div', {}, h('h1', {}, t.name), h('p', { class: 'soft num' }, [t.place, span(t)].filter(Boolean).join(', '))), btn('Edit trip', () => editTrip(t))), t.notes && h('p', { style: 'white-space:pre-wrap;margin-bottom:20px;max-width:65ch' }, t.notes),
    h('div', { class: 'trip-cols' }, h('div', { class: 'tight' }, days.map((d, i) => h('section', { class: 'panel' }, h('div', { class: 'dayhead' }, h('h2', {}, `Day ${i + 1}`, h('span', { class: 'soft small', style: 'margin-left:10px' }, fmt(d))), iconBtn('plus', `Add a plan on day ${i + 1}`, () => editStop(t, null, d))), t.stops.filter((s) => s.date === d).sort((a, b) => (a.time || '').localeCompare(b.time || '')).map(row))), outside.length > 0 && h('section', { class: 'panel' }, h('h2', {}, 'Outside the trip dates'), outside.map(row))),
      h('section', {}, h('h2', { style: 'margin-bottom:10px' }, 'Packing list'), quickAdd('Add something to pack', (what) => save({ ...t, packing: [...t.packing, { id: newId(), what }] })), h('div', { class: 'tight' }, t.packing.map((p) => h('div', { class: `item ${p.done ? 'done' : ''}` }, h('input', { type: 'checkbox', class: 'check', checked: !!p.done, 'aria-label': `Packed: ${p.what}`, onchange: () => save({ ...t, packing: t.packing.map((x) => (x.id === p.id ? { ...x, done: !x.done } : x)) }) }), h('div', { class: 'body' }, h('b', {}, p.what)), iconBtn('x', `Remove ${p.what}`, () => save({ ...t, packing: t.packing.filter((x) => x.id !== p.id) })))))))];
}

// ---------- outfits ----------
let occasion = 'All', picking = false;
const OCCASIONS = ['School', 'Clinic', 'Casual', 'Going out', 'Formal', 'Travel', 'Gym'];
const editOutfit = (o) => form(o ? 'Edit outfit' : 'Add an outfit', [{ k: 'photo', label: 'Photo (optional)', type: 'photo' }, { k: 'name', label: 'Name', required: true, need: 'a name', full: true, hint: 'White polo, navy trousers' }, { k: 'occasion', label: 'For', type: 'select', options: OCCASIONS.map((x) => [x, x]) }, { k: 'weather', label: 'Weather', type: 'select', options: ['Any', 'Hot', 'Mild', 'Cold', 'Rainy'].map((x) => [x, x]) }, { k: 'notes', label: 'Pieces and notes', type: 'textarea' }], o || { occasion: OCCASIONS.includes(occasion) ? occasion : 'School' }, (v) => save(o ? { ...o, ...v } : make('outfits', v)), { ondelete: o && (() => del(o, 'Outfit')) });
async function pickOutfit() {
  const cards = [...document.querySelectorAll('.outfit')];
  if (picking || !cards.length) return;
  picking = true; cards.forEach((c) => c.classList.remove('pick'));
  const last = Math.floor(Math.random() * cards.length);
  if (cards.length > 1 && !matchMedia('(prefers-reduced-motion:reduce)').matches) for (let i = 0; i < 11; i++) { const c = cards[(last + 11 - i) % cards.length]; c.classList.add('flick'); await new Promise((r) => { setTimeout(r, 55 + i * 16); }); c.classList.remove('flick'); }
  cards[last].classList.add('pick'); cards[last].scrollIntoView({ block: 'nearest', behavior: 'smooth' }); picking = false;
}
function pageOutfits() {
  const list = all('outfits').sort((a, b) => !!b.fav - !!a.fav || b.created - a.created), used = OCCASIONS.filter((x) => list.some((o) => o.occasion === x));
  if (!used.includes(occasion)) occasion = 'All';
  const shown = list.filter((o) => occasion === 'All' || o.occasion === occasion);
  return [head('Outfits', list.length > 1 && btn('Pick for me', pickOutfit, { ic: 'shuffle' }), btn('Add an outfit', () => editOutfit(), { cls: 'main', ic: 'plus' })), used.length > 1 && h('div', { class: 'row', style: 'margin-bottom:18px' }, ['All', ...used].map((x) => h('button', { type: 'button', class: 'chip', 'aria-pressed': String(x === occasion), onclick: () => { occasion = x; render(); } }, x))),
    list.length ? h('div', { class: 'cards' }, shown.map((o) => h('article', { class: 'outfit' }, h('button', { type: 'button', onclick: () => editOutfit(o) }, o.photo ? h('img', { src: o.photo, alt: o.name, loading: 'lazy' }) : h('span', { class: 'noimg' }, icon('outfit')), h('span', { class: 'cap' }, h('b', {}, o.name), h('span', { class: 'small soft' }, o.weather === 'Any' ? o.occasion : `${o.occasion}, ${o.weather.toLowerCase()}`))), iconBtn('star', o.fav ? 'Remove from favourites' : 'Add to favourites', () => save({ ...o, fav: !o.fav }), { 'aria-pressed': String(!!o.fav) })))) : empty('Start your lookbook', 'Add outfits with a photo or just a description. Once you have a few, the app can pick one for you.')];
}

// ---------- prompts ----------
let search = '';
const editPrompt = (p) => form(p ? 'Edit prompt' : 'Save a prompt', [{ k: 'title', label: 'Title', required: true, need: 'a title', full: true }, { k: 'text', label: 'Prompt', type: 'textarea', required: true, need: 'the prompt text' }, { k: 'tag', label: 'Tag (optional)', full: true, list: [...new Set(all('prompts').map((x) => x.tag).filter(Boolean))] }], p || {}, (v) => save(p ? { ...p, ...v } : make('prompts', v)), { ondelete: p && (() => del(p, 'Prompt')) });
async function copy(text) { try { await navigator.clipboard.writeText(text); } catch { const t = h('textarea', { value: text, class: 'sr' }); document.body.append(t); t.select(); document.execCommand('copy'); t.remove(); } toast('Copied.'); }
function pagePrompts() {
  const list = all('prompts').sort((a, b) => b.created - a.created), box = h('div', { class: 'tight' });
  const draw = () => { const q = search.toLowerCase(), hit = list.filter((p) => `${p.title} ${p.text} ${p.tag || ''}`.toLowerCase().includes(q)); box.replaceChildren(...(hit.length ? hit.map((p) => h('article', { class: 'panel prompt' }, h('div', { class: 'row' }, h('h2', {}, p.title), p.tag && h('span', { class: 'tag' }, p.tag)), h('pre', { tabindex: 0 }, p.text), h('div', { class: 'row' }, btn('Copy', () => copy(p.text), { cls: 'main' }), btn('Edit', () => editPrompt(p))))) : [h('p', { class: 'soft' }, 'No prompts match.')])); };
  if (list.length) draw();
  return [head('Prompts', btn('Save a prompt', () => editPrompt(), { cls: 'main', ic: 'plus' })), list.length ? [h('input', { type: 'search', 'aria-label': 'Search prompts', placeholder: 'Search prompts', value: search, style: 'margin-bottom:14px', oninput: (e) => { search = e.target.value; draw(); } }), box] : empty('Keep your best prompts here', 'Save the ones you reuse, then copy them with one tap.')];
}

// ---------- backup ----------
let installEvent = null;
function settings() {
  const file = h('input', { type: 'file', accept: '.json,application/json', class: 'sr', tabindex: -1, 'aria-label': 'Backup file', onchange: async (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) restore(f, d); } });
  const install = installEvent ? btn('Install on this device', async () => { installEvent.prompt(); installEvent = null; d.close(); }, { cls: 'main' }) : h('p', { class: 'soft' }, location.protocol === 'file:' ? 'You are using the single-file version. Bookmark it to come back quickly.' : matchMedia('(display-mode:standalone)').matches ? 'Installed on this device.' : 'On iPhone, open this page in Safari, tap Share, then Add to Home Screen. On Android or a computer, use Install app in the browser menu.');
  const last = setting('backup');
  const d = dialog('Backup and install', h('div', { class: 'stack' }, h('section', { class: 'tight' }, h('h3', {}, 'Install'), install), h('section', { class: 'tight' }, h('h3', {}, 'Backup'), h('p', { class: 'soft' }, 'Everything is stored only on this device. Save a backup now and then, and load it on your other device to copy your things across.'), h('p', { class: 'small soft' }, last ? `Last backup: ${nice(last)}` : 'No backup saved yet.'), h('div', { class: 'row' }, btn('Save a backup', () => { backup(); d.close(); }, { cls: 'main' }), btn('Load a backup', () => file.click()), file))));
}
function backup() {
  const blob = new Blob([JSON.stringify({ app: 'school-and-personal', version: 1, saved: new Date().toISOString(), records: [...data.values()].filter((r) => r.col !== 'settings') })], { type: 'application/json' });
  const a = h('a', { href: URL.createObjectURL(blob), download: `my-app-backup-${today()}.json` }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  setSetting('backup', today());
}
// Only well-formed records get in, so a damaged file cannot break the app.
const NEEDS = { events: ['title', 'start', 'end', 'repeat'], reminders: ['title', 'date', 'time'], todos: ['title'], trips: ['name', 'from', 'to'], outfits: ['name', 'occasion', 'weather'], prompts: ['title', 'text'], quotes: ['text'] };
const validRecord = (r) => r && typeof r.id === 'string' && NEEDS[r.col]?.every((k) => typeof r[k] === 'string' && r[k]) && [r.from, r.to, r.date].every((x) => !x || /^\d{4}-\d\d-\d\d$/.test(x)) && [r.start, r.end, r.time].every((x) => !x || /^\d\d:\d\d$/.test(x)) && (r.col !== 'trips' || (Array.isArray(r.stops) && Array.isArray(r.packing))) && (r.col !== 'events' || L.KINDS.includes(r.kind)) && (!r.photo || /^data:image\//.test(r.photo));
async function restore(file, parent) {
  let recs;
  try { const j = JSON.parse(await file.text()); if (j.app !== 'school-and-personal') throw 0; recs = j.records.filter(validRecord); } catch { return toast('That is not a backup from this app.'); }
  parent.close();
  const keep = [...data.values()], mine = keep.filter((r) => r.col !== 'settings').length;
  const apply = async (next, msg) => { try { await db.replaceAll(next); } catch { return failed(); } data.clear(); next.forEach((r) => data.set(r.id, r)); rollQuote(); render(); toast(msg, [['Undo', () => apply(keep, 'Put back as it was.')]]); };
  if (!mine) return apply([...keep, ...recs], `${recs.length} items loaded.`);
  const d = dialog('Load this backup?', h('div', { class: 'stack' }, h('p', {}, `The backup has ${recs.length} items. This device has ${mine}.`), h('div', { class: 'foot' }, btn('Replace everything here', () => { d.close(); apply([...keep.filter((r) => r.col === 'settings'), ...recs], 'Backup loaded.'); }), btn('Combine both', () => { d.close(); apply([...new Map([...keep, ...recs].map((r) => [r.id, r])).values()], 'Backup combined with what was here.'); }, { cls: 'main' }))));
}

// ---------- shell ----------
const head = (title, ...actions) => h('div', { class: 'head' }, h('h1', {}, title), h('div', { class: 'row' }, actions));
const empty = (title, text, action) => h('div', { class: 'empty' }, h('h2', {}, title), h('p', { class: 'soft' }, text), action);
const WORLDS = { school: [['today', 'Today', 'today', pageToday], ['schedule', 'Schedule', 'schedule', pageSchedule], ['reminders', 'Reminders', 'bell', pageReminders], ['todo', 'To-do', 'todo', pageTodo]], personal: [['travel', 'Travel', 'travel', pageTravel], ['outfits', 'Outfits', 'outfit', pageOutfits], ['prompts', 'Prompts', 'prompt', pagePrompts]] };
let world = 'school';
const view = { school: 'today', personal: 'travel' };
let shownKey = '';
function go(w, v) { world = w; if (v) view[w] = v; if (v === 'travel') tripId = null; setSetting('view', { world, view }); render(); }

function render() {
  const [id, , , page] = WORLDS[world].find((p) => p[0] === view[world]) || WORLDS[world][0], key = `${world}/${id}/${id === 'travel' ? tripId : ''}`, moved = key !== shownKey;
  document.documentElement.dataset.world = world;
  $('meta[name=theme-color]').content = world === 'school' ? '#0c5a50' : '#7a2560';
  const app = $('#app');
  if (!$('.shell')) app.append(h('div', { class: 'shell' }, h('header', { class: 'side' }, h('div', { class: 'switch', role: 'group', 'aria-label': 'Area' }, h('button', { type: 'button', 'data-w': 'school', onclick: () => go('school') }, 'School'), h('button', { type: 'button', 'data-w': 'personal', onclick: () => go('personal') }, 'Personal')), h('nav', { class: 'nav', 'aria-label': 'Sections' }), h('div', { class: 'side-end' }, h('button', { type: 'button', 'aria-label': 'Backup and install', onclick: settings }, icon('gear'), h('span', {}, 'Backup and install')))), h('main')));
  document.querySelectorAll('.switch button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.w === world)));
  const due = all('reminders').filter((r) => L.isDue(r, new Date())).length;
  $('.nav').replaceChildren(...WORLDS[world].map(([v, label, ic]) => h('button', { type: 'button', 'aria-current': v === id ? 'page' : null, onclick: () => go(world, v) }, icon(ic), label, v === 'reminders' && due > 0 && h('span', { class: 'badge', 'aria-label': `${due} due` }, String(due)))));
  const main = $('main'), scroll = $('.week'), pos = scroll && [scroll.scrollLeft, scroll.scrollTop], openDetails = !moved && !!$('main details[open]');
  const body = h('div', { class: moved ? 'page' : '' }, page());
  const rail = $('.rail');
  if (world === 'school' && rail && $('.with-rail')) { rail.previousElementSibling.replaceWith(body); } else if (world === 'school') { main.replaceChildren(h('div', { class: 'with-rail' }, body, quoteCard())); rollQuote(); fillQuote(); tickQuote(); } else main.replaceChildren(body);
  if (openDetails) $('main details')?.setAttribute('open', '');
  if (!moved && pos && $('.week')) $('.week').scrollTo(...pos);
  if (moved) { shownKey = key; scrollTo(0, 0); }
}

async function reload() { data.clear(); (await db.loadAll()).forEach((r) => data.set(r.id, r)); }
(async () => {
  try { await reload(); } catch { document.body.prepend(h('p', { style: 'padding:24px' }, 'This browser is blocking storage, so nothing can be saved. Open the app in a normal, non-private window.')); return; }
  const v = setting('view'); if (v) { world = v.world in WORLDS ? v.world : 'school'; Object.assign(view, v.view); }
  render(); checkReminders();
  setInterval(() => { tickQuote(); checkReminders(); }, 1000);
  let day = today();
  setInterval(() => { if (day !== today()) { day = today(); week = L.weekStart(day); } if (!$('dialog') && !document.activeElement?.matches('input,textarea,select') && ['today', 'schedule'].includes(view[world])) render(); }, 60000);
  narrow.addEventListener('change', render);
  // Pick up changes made in another tab.
  document.addEventListener('visibilitychange', async () => { if (!document.hidden && !$('dialog') && !document.activeElement?.value) { await reload().catch(() => {}); render(); } });
  navigator.storage?.persist?.().catch(() => {});
  addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEvent = e; });
  if (location.protocol.startsWith('http') && 'serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
})();
