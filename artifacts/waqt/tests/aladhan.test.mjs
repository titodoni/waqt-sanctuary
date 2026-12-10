import assert from 'node:assert/strict';
import test from 'node:test';
import { parseAladhanTimings } from '../lib/aladhan.ts';

const full = {
  timings: {
    Fajr: '2026-12-07T04:30:00+07:00', Sunrise: '2026-12-07T05:50:00+07:00', Dhuhr: '2026-12-07T11:50:00+07:00',
    Asr: '2026-12-07T15:15:00+07:00', Maghrib: '2026-12-07T18:00:00+07:00', Isha: '2026-12-07T19:10:00+07:00',
  },
};

test('parses all six times with display strings', () => {
  const r = parseAladhanTimings(full);
  assert.deepEqual(r.missing, []);
  assert.equal(r.display.isha, '19:10');
  assert.equal(r.times.fajr, Date.parse(full.timings.Fajr));
});

test('one unparseable time is reported missing and others survive', () => {
  const r = parseAladhanTimings({ timings: { ...full.timings, Isha: 'Invalid date' } });
  assert.deepEqual(r.missing, ['isha']);
  assert.equal('isha' in r.times, false);
  assert.equal('isha' in r.display, false);
  assert.equal(r.display.maghrib, '18:00');
});

test('absent, empty and non-string values are missing, never invented', () => {
  const t = { ...full.timings, Fajr: '', Sunrise: null, Asr: 123 };
  delete t.Dhuhr;
  const r = parseAladhanTimings({ timings: t });
  assert.deepEqual(r.missing.sort(), ['asr', 'dhuhr', 'fajr', 'sunrise']);
  assert.deepEqual(Object.keys(r.times).sort(), ['isha', 'maghrib']);
});

test('missing timings object marks everything missing without throwing', () => {
  assert.equal(parseAladhanTimings(undefined).missing.length, 6);
  assert.equal(parseAladhanTimings({}).missing.length, 6);
});
