import assert from 'node:assert/strict';
import test from 'node:test';
import { pickNextReminder } from '../lib/reminder.ts';

const on = { fajr: true, dhuhr: true, asr: true, maghrib: true, isha: true };
const ws = [
  { key: 'isha', start: 400 }, { key: 'asr', start: 200 }, { key: 'dhuhr', start: 100 }, { key: 'maghrib', start: 300 },
];

test('picks earliest future window regardless of order', () => {
  assert.equal(pickNextReminder(ws, 150, on, false)?.key, 'asr');
});
test('window starting exactly now is not future', () => {
  assert.equal(pickNextReminder(ws, 200, on, false)?.key, 'maghrib');
});
test('skips disabled prayers', () => {
  assert.equal(pickNextReminder(ws, 150, { ...on, asr: false }, false)?.key, 'maghrib');
});
test('none in rest mode, when all disabled, or all past', () => {
  assert.equal(pickNextReminder(ws, 0, on, true), null);
  assert.equal(pickNextReminder(ws, 0, { fajr: false, dhuhr: false, asr: false, maghrib: false, isha: false }, false), null);
  assert.equal(pickNextReminder(ws, 500, on, false), null);
});
test('jumuah follows dhuhr toggle; unknown keys ignored', () => {
  assert.equal(pickNextReminder([{ key: 'jumuah', start: 10 }], 0, on, false)?.key, 'jumuah');
  assert.equal(pickNextReminder([{ key: 'jumuah', start: 10 }], 0, { ...on, dhuhr: false }, false), null);
  assert.equal(pickNextReminder([{ key: 'sunrise', start: 10 }], 0, on, false), null);
});
