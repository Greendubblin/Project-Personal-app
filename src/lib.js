// Pure helpers: dates, schedule occurrences, reminders, quotes and timetable parsing.
// Nothing in here touches the page, so it can all be tested in Node.

export const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
export const KINDS = ['Lecture', 'Lab', 'Clinical', 'Exam', 'Other'];
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const DAY_MIN = 1440;

const pad = (n) => String(n).padStart(2, '0');

// ---------- dates ----------
export const isoDate = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const fromIso = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
export const addDays = (iso, n) => { const d = fromIso(iso); d.setDate(d.getDate() + n); return isoDate(d); };
export const weekday = (iso) => (fromIso(iso).getDay() + 6) % 7; // Monday = 0
export const weekStart = (iso) => addDays(iso, -weekday(iso));
export const toMin = (hhmm) => { const [h, m] = hhmm.split(':').map(Number); return h * 60 + m; };
export const toHHMM = (min) => { const m = ((min % DAY_MIN) + DAY_MIN) % DAY_MIN; return `${pad(Math.floor(m / 60))}:${pad(m % 60)}`; };
export const daysBetween = (a, b) => Math.round((fromIso(b) - fromIso(a)) / 864e5);

// ---------- schedule ----------
export function occursOn(ev, iso) {
  if (ev.repeat === 'once') return ev.date === iso;
  return Number(ev.day) === weekday(iso) && !(ev.from && iso < ev.from) && !(ev.until && iso > ev.until);
}

// Pieces of events visible on one date. A night duty (end before start) spills into the next morning.
export function segmentsOn(events, iso) {
  const out = [];
  const prev = addDays(iso, -1);
  for (const ev of events) {
    const s = toMin(ev.start), e = toMin(ev.end), overnight = e <= s;
    if (occursOn(ev, iso)) out.push({ ev, s, e: overnight ? DAY_MIN : e, overnight });
    if (overnight && e > 0 && occursOn(ev, prev)) out.push({ ev, s: 0, e, continued: true });
  }
  return out.sort((a, b) => a.s - b.s || a.e - b.e);
}

// Gives overlapping segments their own lanes: adds {lane, lanes}.
export function layoutLanes(segments) {
  let group = [], groupEnd = -1;
  const close = () => { const n = Math.max(0, ...group.map((g) => g.lane + 1)); group.forEach((g) => { g.lanes = n; }); group = []; };
  for (const seg of segments) {
    if (group.length && seg.s >= groupEnd) { close(); groupEnd = -1; }
    let lane = 0;
    while (group.some((g) => g.lane === lane && g.e > seg.s)) lane++;
    seg.lane = lane;
    group.push(seg);
    groupEnd = Math.max(groupEnd, seg.e);
  }
  close();
  return segments;
}

// ---------- reminders ----------
export const reminderTime = (r) => { const d = fromIso(r.date); d.setHours(0, toMin(r.time), 0, 0); return d; };
export const isDue = (r, now) => !r.done && reminderTime(r) <= now;

// Completing a repeating reminder moves it to its next future time instead of closing it.
export function completeReminder(r, now) {
  if (r.repeat !== 'daily' && r.repeat !== 'weekly') return { ...r, done: true };
  const step = r.repeat === 'daily' ? 1 : 7;
  let next = r.base ? { ...r, ...r.base } : { ...r };
  delete next.base;
  do { next = { ...next, date: addDays(next.date, step) }; } while (reminderTime(next) <= now);
  return next;
}
export function snoozeReminder(r, now, minutes = 10) {
  const t = new Date(now.getTime() + minutes * 60000);
  return { ...r, base: r.base || { date: r.date, time: r.time }, date: isoDate(t), time: `${pad(t.getHours())}:${pad(t.getMinutes())}` };
}

// ---------- quotes ----------
export const QUOTE_MS = 10 * 60 * 1000;
export const quoteSlot = (now) => Math.floor(now / QUOTE_MS);
export function pickQuote(quotes, lastId, rnd = Math.random) {
  const pool = quotes.length > 1 ? quotes.filter((q) => q.id !== lastId) : quotes;
  return pool[Math.floor(rnd() * pool.length)] || null;
}
// One quote per line; an author may follow a dash: "Text - Author".
export function parseQuotes(text) {
  return text.split(/\r?\n/).map((l) => l.trim().replace(/^(\d+[.)]|[•*-])\s+/, '')).filter(Boolean).map((l) => {
    const m = l.match(/^(.+?)\s*(?:[—–]\s*|\s-\s+)([^—–]{2,60})$/);
    const strip = (s) => s.trim().replace(/^["“”']+|["“”']+$/g, '');
    return m ? { text: strip(m[1]), author: strip(m[2]) } : { text: strip(l), author: '' };
  });
}

// ---------- reading a timetable ----------
const DAY_RE = /^(mon|tue|wed|thu|fri|sat|sun)(?:day|s|sday|nesday|r|rs|rsday|urday)?$/i;
export function dayIndex(word) {
  const m = word.replace(/[^a-z]/gi, '').match(DAY_RE);
  return m ? ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'].indexOf(m[1].toLowerCase()) : -1;
}
// "MWF", "TTh", "Mon/Wed", "Tues & Thurs"
export function dayList(token) {
  const parts = token.split(/[^a-z]+/i).filter(Boolean).map(dayIndex);
  if (parts.length && parts.every((d) => d >= 0)) return [...new Set(parts)];
  if (/^(M|T(?!h)|W|Th|F|Sa|Su){2,}$/.test(token)) {
    const map = { M: 0, T: 1, W: 2, Th: 3, F: 4, Sa: 5, Su: 6 };
    return [...new Set(token.match(/Th|Sa|Su|M|T|W|F/g).map((t) => map[t]))];
  }
  return [];
}

const T = '(\\d{1,2})(?:\\s?[:.]\\s?(\\d{2})|(\\d{2})(?!\\d))?\\s*(?:([ap])\\.?\\s?m\\b\\.?)?';
const RANGE_RE = new RegExp(`(?<![\\d:.])${T}\\s*(?:-|–|—|~|to|until)+\\s*${T}(?![\\d:])`, 'i');
const SINGLE_RE = new RegExp(`(?<![\\d:.])${T}(?![\\d:])`, 'i');

function clock(h, m, compact, ap) {
  h = Number(h); const min = Number(m ?? compact ?? 0);
  if (h > 24 || min > 59) return null;
  if (ap) { if (h > 12) ap = null; else h = (h % 12) + (/p/i.test(ap) ? 12 : 0); }
  return h * 60 + min;
}
// Timetables often leave out am/pm: treat 1 to 6 o'clock as afternoon unless the sheet is clearly 24-hour.
const guessPm = (t, ap, h24) => (!ap && !h24 && t >= 60 && t < 420 ? t + 720 : t);

export function parseRange(text, h24 = false) {
  const m = text.match(RANGE_RE);
  if (!m) return null;
  const [raw, h1, m1, c1, a1, h2, m2, c2, a2] = m;
  if (!(m1 || c1 || a1 || m2 || c2 || a2)) return null; // "3-4" on its own is not a time
  let s = clock(h1, m1, c1, a1), e = clock(h2, m2, c2, a2);
  if (s == null || e == null) return null;
  if (!a1 && a2 && Number(h1) <= 12) { const same = clock(h1, m1, c1, a2); s = same < e ? same : s; }
  else s = guessPm(s, a1, h24);
  if (!a2) { e = guessPm(e, a2, h24); if (e <= s && s < 780 && e < 720) e += 720; }
  return { start: toHHMM(s), end: toHHMM(e), raw };
}
export function parseTime(text, h24 = false) {
  const m = text.match(SINGLE_RE);
  if (!m || !(m[2] || m[3] || m[4] || /^\W*\d{1,2}\W*$/.test(text))) return null;
  const t = clock(m[1], m[2], m[3], m[4]);
  return t == null ? null : toHHMM(guessPm(t, m[4], h24));
}
const is24h = (text) => /(?<![\d:.])(1[3-9]|2[0-3])[:.]\d{2}/.test(text);

export function guessKind(title) {
  if (/\b(exam|quiz|test|assessment|osce|midterm|finals?|shifting)\b/i.test(title)) return 'Exam';
  if (/\b(lab|laboratory|dissection|practical)\b/i.test(title)) return 'Lab';
  if (/\b(ward|clinic|clinical|clerkship|duty|rotation|rounds?|hospital|bedside)\b/i.test(title)) return 'Clinical';
  if (/\b(break|lunch|recess|study|free|self)\b/i.test(title)) return 'Other';
  return 'Lecture';
}

const LOC_RE = /\b(?:room|rm|hall|bldg|building|theat(?:re|er)|auditorium|lt|lr|venue|floor|lab)(?![a-z])\.?\s*[:#]?\s*[a-z]?-?\d+[a-z]?|\b(?:main|lecture)\s+(?:hall|theat(?:re|er)|auditorium)\b(?:\s*[a-z0-9]{1,3}\b)?|\b[A-Z]{1,3}-?\d{3,4}\b/i;
const PERSON_RE = /^(dr|prof|professor|mr|ms|mrs|engr)\b\.?/i;
export const onlyPlace = (s) => { const m = s.match(LOC_RE); return !!m && tidy(s.replace(m[0], '')) === ''; };
const tidy = (s) => s.replace(/[|_\[\]{}]+/g, ' ').replace(/\s+/g, ' ').replace(/^[\s\-–—:;,.•*]+|[\s\-–—:;,(]+$/g, '').trim();

function describe(lines) {
  const title = [], notes = [];
  let location = '';
  lines.forEach((line, i) => {
    let l = line;
    const loc = l.match(LOC_RE);
    if (loc && !location && (i > 0 || tidy(l.replace(loc[0], '')).length > 2)) { location = tidy(loc[0]); l = l.replace(loc[0], ' '); }
    l = tidy(l);
    if (!l) return;
    if (PERSON_RE.test(l)) notes.push(l); else title.push(l);
  });
  return { title: title.join(' '), location, notes: notes.join(', ') };
}

function dateIn(text, year) {
  let m = text.match(/\b(20\d\d)-(\d{1,2})-(\d{1,2})\b/);
  if (m) return { date: `${m[1]}-${pad(m[2])}-${pad(m[3])}`, raw: m[0] };
  const mon = `(${MONTHS.join('|')})[a-z]*\\.?`;
  m = text.match(new RegExp(`\\b${mon}\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:,?\\s+(20\\d\\d))?(?![\\d:])`, 'i'));
  let month, day, y;
  if (m) [, month, day, y] = m;
  else {
    m = text.match(new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+${mon}(?:,?\\s+(20\\d\\d))?(?![\\d:])`, 'i'));
    if (!m) return null;
    [, day, month, y] = m;
  }
  if (day < 1 || day > 31) return null;
  return { date: `${y || year}-${pad(MONTHS.indexOf(month.toLowerCase()) + 1)}-${pad(day)}`, raw: m[0] };
}

// A list such as "Mon 8:00-10:00 Anatomy, Room 204", with day or date headings also allowed.
export function parseList(text, year = new Date().getFullYear()) {
  const h24 = is24h(text), out = [];
  let days = [], date = null;
  for (const line of text.split(/\r?\n/)) {
    let rest = line;
    const range = parseRange(line, h24);
    if (range) rest = rest.replace(range.raw, ' ');
    const d = dateIn(rest, year);
    if (d) rest = rest.replace(d.raw, ' ');
    let found = [];
    rest = rest.split(/(\s+|,|\|)/).filter((tok) => { const l = dayList(tok); if (l.length) found.push(...l); return !l.length; }).join('');
    if (d) { date = d.date; days = []; } else if (found.length) { days = [...new Set(found)]; date = null; }
    if (!range) {
      // A line under an entry is usually its room or lecturer.
      const prev = out[out.length - 1];
      if (prev && !d && !found.length && tidy(rest)) {
        const x = describe([rest]);
        if (x.location && !x.title && !prev.location) prev.location = x.location;
        else if (x.notes && !x.title && !prev.notes) prev.notes = x.notes;
      }
      continue;
    }
    const info = describe(rest.split(/\s*[|,;]\s*|\s{3,}/));
    for (const day of date ? [null] : days.length ? days : [0]) {
      out.push({ ...info, kind: guessKind(info.title), start: range.start, end: range.end, ...(date ? { repeat: 'once', date } : { repeat: 'weekly', day }), unsure: !info.title || (!date && !days.length) });
    }
  }
  return out;
}

const median = (a) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)] || 0;

export function textLines(words) {
  const h = median(words.map((w) => w.y1 - w.y0)) || 1, rows = [];
  for (const w of [...words].sort((a, b) => a.y0 + a.y1 - b.y0 - b.y1)) {
    const c = (w.y0 + w.y1) / 2, row = rows[rows.length - 1];
    if (row && Math.abs(c - row.c) < h * 0.6) { row.words.push(w); row.c += (c - row.c) / row.words.length; } else rows.push({ c, words: [w] });
  }
  return rows.map((r) => r.words.sort((a, b) => a.x0 - b.x0));
}
const lineText = (ws) => ws.map((w) => w.text).join(' ');

// A grid timetable. `t` runs along time and `d` along days, so days may be columns or rows.
function parseGrid(words, lines, daysAcross) {
  const box = (w) => (daysAcross ? { t0: w.y0, t1: w.y1, d0: w.x0, d1: w.x1 } : { t0: w.x0, t1: w.x1, d0: w.y0, d1: w.y1 });
  const all = words.map((w) => ({ w, ...box(w), day: dayIndex(w.text) }));
  const size = median(words.map((w) => w.y1 - w.y0));
  const mid = (b, k) => (b[k + '0'] + b[k + '1']) / 2;
  // The header is the band holding the most different days.
  let head = [];
  for (const a of all.filter((x) => x.day >= 0)) {
    const seen = new Map();
    for (const b of all) if (b.day >= 0 && Math.abs(mid(b, 't') - mid(a, 't')) < size * (daysAcross ? 1.5 : 4) && !seen.has(b.day)) seen.set(b.day, b);
    if (seen.size > head.length) head = [...seen.values()];
  }
  if (head.length < 2) return [];
  head.sort((a, b) => mid(a, 'd') - mid(b, 'd'));
  const centres = head.map((h) => mid(h, 'd')), gap = median(centres.slice(1).map((c, i) => c - centres[i]));
  const headEnd = Math.max(...head.map((h) => h.t1));
  const bars = daysAcross ? lines.h.map((l) => ({ at: l.y, a: l.x0, b: l.x1 })) : lines.v.map((l) => ({ at: l.x, a: l.y0, b: l.y1 }));
  const barsIn = (d0, d1) => {
    const hits = bars.map((b) => ({ at: b.at, cover: Math.max(0, Math.min(b.b, d1) - Math.max(b.a, d0)) })).sort((a, b) => a.at - b.at);
    const merged = [];
    for (const b of hits) { const m = merged[merged.length - 1]; if (m && b.at - m.at < size * 0.5) m.cover += b.cover; else merged.push({ ...b }); }
    return merged.filter((b) => b.cover > (d1 - d0) * 0.6).map((b) => b.at);
  };
  const bounds = (list, c0, c1) => [Math.max(-Infinity, ...list.filter((b) => b <= c0 + size * 0.4)), Math.min(Infinity, ...list.filter((b) => b >= c1 - size * 0.4))];

  // Time labels sit beside the first day (days across) or above it (days down).
  const labelZone = daysAcross
    ? all.filter((b) => mid(b, 'd') < centres[0] - gap / 2 && b.t0 > headEnd - size * 0.3)
    : all.filter((b) => mid(b, 'd') < centres[0] - Math.min(gap / 2, size * 0.8) && b.t0 > headEnd - size * 0.3);
  const h24 = is24h(words.map((w) => w.text).join(' '));
  let slots = [];
  if (daysAcross) {
    const zone0 = Math.min(...labelZone.map((b) => b.d0)), zone1 = Math.max(...labelZone.map((b) => b.d1));
    const cuts = labelZone.length ? barsIn(zone0, zone1) : [];
    for (const row of textLines(labelZone.map((b) => b.w))) {
      const y0 = Math.min(...row.map((w) => w.y0)), y1 = Math.max(...row.map((w) => w.y1));
      const last = slots[slots.length - 1];
      // Labels wrapped over two lines ("8:00 -" / "9:00") belong to one slot.
      const joined = last && !parseRange(last.text, h24) && !cuts.some((c) => c > last.t1 - size * 0.4 && c < y0 + size * 0.4) && y0 - last.t1 < size * 1.2 && (/[-–—]\s*$/.test(last.text) || /^\s*[-–—]/.test(lineText(row)) || cuts.length > 2);
      if (joined) { const txt = `${last.text.replace(/[-–—]\s*$/, '')} - ${lineText(row).replace(/^\s*[-–—]\s*/, '')}`; if (parseRange(txt, h24)) { last.text = txt; last.t1 = y1; continue; } }
      slots.push({ text: lineText(row), t0: y0, t1: y1 });
    }
    slots.forEach((s) => { [s.c0, s.c1] = bounds(cuts, s.t0, s.t1); });
  } else {
    const sorted = labelZone.sort((a, b) => a.t0 - b.t0);
    const zone0 = Math.min(...sorted.map((b) => b.d0)), zone1 = Math.max(...sorted.map((b) => b.d1));
    const cuts = sorted.length ? barsIn(zone0, zone1) : [];
    for (const b of sorted) {
      const last = slots[slots.length - 1];
      if (last && b.t0 - last.t1 < size * 0.9 && !cuts.some((c) => c > last.t1 - size * 0.4 && c < b.t0 + size * 0.4)) { last.ws.push(b.w); last.t1 = Math.max(last.t1, b.t1); } else slots.push({ ws: [b.w], t0: b.t0, t1: b.t1 });
    }
    slots.forEach((s) => { s.text = textLines(s.ws).map(lineText).join(' '); [s.c0, s.c1] = bounds(cuts, s.t0, s.t1); });
  }
  slots = slots.map((s) => { const r = parseRange(s.text, h24); return { ...s, start: r ? r.start : parseTime(s.text, h24), end: r ? r.end : null }; }).filter((s) => s.start);
  slots.forEach((s, i) => {
    const next = slots[i + 1], prev = slots[i - 1];
    s.end ||= next ? next.start : toHHMM(toMin(s.start) + 60);
    if (!Number.isFinite(s.c0)) s.c0 = prev ? (prev.t1 + s.t0) / 2 : s.t0 - size;
    if (!Number.isFinite(s.c1)) s.c1 = next ? (s.t1 + next.t0) / 2 : s.t1 + size * 3;
  });

  const out = [];
  head.forEach((h, i) => {
    const d0 = i ? (centres[i - 1] + centres[i]) / 2 : centres[i] - gap / 2;
    const d1 = i < head.length - 1 ? (centres[i] + centres[i + 1]) / 2 : centres[i] + gap / 2;
    const start = daysAcross ? headEnd + size * 0.2 : headEnd + size * 0.5;
    const cell = all.filter((b) => mid(b, 'd') > d0 && mid(b, 'd') < d1 && b.t0 > start - size * 0.5 && b !== h);
    const inset = (d1 - d0) * 0.15, cuts = barsIn(d0 + inset, d1 - inset);
    // Group words that share a cell: the same ruled box, or failing that the same time slot.
    const groups = new Map();
    for (const b of cell) {
      const [c0, c1] = bounds(cuts, mid(b, 't'), mid(b, 't'));
      let key, range;
      if (Number.isFinite(c0) && Number.isFinite(c1)) { key = `c${c0}`; range = [c0, c1]; } else {
        const s = slots.findIndex((x) => mid(b, 't') >= x.c0 && mid(b, 't') < x.c1);
        key = `s${s}`; range = s >= 0 ? [slots[s].c0, slots[s].c1] : [b.t0, b.t1];
      }
      if (!groups.has(key)) groups.set(key, { range, ws: [] });
      groups.get(key).ws.push(b.w);
    }
    const found = [];
    for (const g of [...groups.values()].sort((a, b) => a.range[0] - b.range[0])) {
      let txt = textLines(g.ws).map(lineText);
      const own = txt.map((l) => parseRange(l, h24)).find(Boolean);
      if (own) txt = txt.map((l) => l.replace(own.raw, ' '));
      const info = describe(txt);
      if (info.title.replace(/[^a-z0-9]/gi, '').length < 2) continue;
      // Without ruled lines, a class spanning two slots can leave its room alone in the second one.
      const above = found[found.length - 1], loc = txt.length === 1 && txt[0].match(LOC_RE);
      if (!cuts.length && !own && loc && tidy(txt[0].replace(loc[0], '')) === '' && above && !above.location) {
        const s = slots.find((x) => x.c0 === g.range[0]);
        above.location = tidy(loc[0]);
        if (s && s.start === above.end) above.end = s.end;
        continue;
      }
      const hit = slots.filter((s) => Math.min(s.c1, g.range[1]) - Math.max(s.c0, g.range[0]) > (s.c1 - s.c0) * 0.5);
      if (!own && !hit.length && slots.length > 1) continue; // stray marks outside the timetable
      const time = own || (hit.length ? { start: hit[0].start, end: hit[hit.length - 1].end } : null);
      const item = { ...info, kind: guessKind(info.title), repeat: 'weekly', day: h.day, start: time?.start || '08:00', end: time?.end || '09:00', unsure: !time || onlyPlace(info.title) || g.ws.some((w) => w.conf < 55) };
      const prev = found[found.length - 1];
      if (prev && !own && prev.title === item.title && prev.end === item.start) prev.end = item.end; else found.push(item);
    }
    out.push(...found);
  });
  return out;
}

// words: [{text,x0,y0,x1,y1,conf}], lines: {h:[{y,x0,x1}], v:[{x,y0,y1}]}
export function parseTimetable(words, lines = { h: [], v: [] }, year) {
  const clean = words.filter((w) => /[a-z0-9]/i.test(w.text) || /^[-–—]$/.test(w.text.trim()));
  if (!clean.length) return [];
  const list = parseList(textLines(clean).map(lineText).join('\n'), year);
  const sure = (r) => r.filter((x) => !x.unsure).length + r.length / 10;
  return [parseGrid(clean, lines, true), parseGrid(clean, lines, false), list.filter((x) => x.title)].reduce((best, r) => (sure(r) > sure(best) ? r : best), []);
}
