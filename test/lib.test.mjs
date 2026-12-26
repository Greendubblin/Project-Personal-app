import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../src/lib.js';

test('times without am/pm are read the way timetables mean them', () => {
  const r = (s, h) => { const x = L.parseRange(s, h); return x && `${x.start}-${x.end}`; };
  assert.equal(r('8:00-10:00'), '08:00-10:00');
  assert.equal(r('8:00 AM - 12:00 PM'), '08:00-12:00');
  assert.equal(r('10-12 PM'), '10:00-12:00');
  assert.equal(r('11:30-1:00'), '11:30-13:00');
  assert.equal(r('1:00 – 3:00'), '13:00-15:00');
  assert.equal(r('0800-0930'), '08:00-09:30');
  assert.equal(r('19:00-07:00', true), '19:00-07:00');
  assert.equal(r('1-3pm'), '13:00-15:00');
  assert.equal(r('Unit 3-4'), null);
});
test('day shorthand', () => {
  assert.deepEqual(L.dayList('MWF'), [0, 2, 4]);
  assert.deepEqual(L.dayList('TTh'), [1, 3]);
  assert.deepEqual(L.dayList('Mon/Wed'), [0, 2]);
  assert.deepEqual(L.dayList('Anatomy'), []);
  assert.equal(L.dayIndex('THURSDAY'), 3);
  assert.equal(L.dayIndex('Sunny'), -1);
});
test('list schedules', () => {
  const x = L.parseList('Monday\n8:00-10:00 Anatomy, Room 204\n1:00-4:00 PM Histology Lab\nTTh 9:00-10:30 Biochemistry\n5 January 2027 9:00-11:00 Physiology Exam');
  assert.deepEqual(x.map((e) => [e.title, e.day ?? e.date, e.start, e.end]), [['Anatomy', 0, '08:00', '10:00'], ['Histology Lab', 0, '13:00', '16:00'], ['Biochemistry', 1, '09:00', '10:30'], ['Biochemistry', 3, '09:00', '10:30'], ['Physiology Exam', '2027-01-05', '09:00', '11:00']]);
  assert.equal(x[0].location, 'Room 204');
  assert.equal(x[4].kind, 'Exam');
});
test('night duty spills into the next morning', () => {
  const ev = { repeat: 'weekly', day: 6, start: '19:00', end: '07:00' };
  assert.deepEqual(L.segmentsOn([ev], '2027-01-03').map((s) => [s.s, s.e]), [[1140, 1440]]);
  assert.deepEqual(L.segmentsOn([ev], '2027-01-04').map((s) => [s.s, s.e]), [[0, 420]]);
});
test('overlapping classes get lanes', () => {
  const s = L.layoutLanes([{ s: 0, e: 60 }, { s: 30, e: 90 }, { s: 60, e: 80 }, { s: 90, e: 100 }]);
  assert.deepEqual(s.map((x) => [x.lane, x.lanes]), [[0, 2], [1, 2], [0, 2], [0, 1]]);
});
test('repeating reminders move on, and snoozing keeps the original time', () => {
  const now = new Date(2027, 0, 10, 9, 0), r = { date: '2027-01-08', time: '08:00', repeat: 'daily' };
  assert.equal(L.completeReminder(r, now).date, '2027-01-11');
  const z = L.snoozeReminder(r, now);
  assert.equal(z.time, '09:10');
  assert.deepEqual([L.completeReminder(z, now).date, L.completeReminder(z, now).time], ['2027-01-11', '08:00']);
  assert.equal(L.completeReminder({ ...r, repeat: 'none' }, now).done, true);
});
test('quotes', () => {
  assert.deepEqual(L.parseQuotes('1. "Keep going" - Jo Tan\nWell-being matters\n\n“Begin.” — A. B.'), [{ text: 'Keep going', author: 'Jo Tan' }, { text: 'Well-being matters', author: '' }, { text: 'Begin.', author: 'A. B.' }]);
  assert.equal(L.pickQuote([{ id: 1 }, { id: 2 }], 1, () => 0).id, 2);
  assert.equal(L.quoteSlot(10 * 60000) - L.quoteSlot(10 * 60000 - 1), 1);
});
