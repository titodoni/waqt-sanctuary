import assert from 'node:assert/strict';
import test from 'node:test';
import { dedupeFocusLog, dedupeRecords, filterPendingNativeWindows, mergePersistedSettings, normalizeRest, overlapsRest, selectActiveWindow, buildMultiDayWindows, callMinutesLeft, scorePrayer, toggleRest, upsertRecord, classifyTiming, migrateRecords, recordKind, isAtTheCall, shiftDayKey, computeStreak } from '../lib/state.ts';
import { buildOverpassQuery, parseOverpassMosques } from '../lib/overpass.ts';
import { inferMethodForCoords } from '../lib/cities.ts';

const original = {
  id: '2026-12-07:dhuhr', dayKey: '2026-12-07', prayer: 'dhuhr',
  completedAt: 100, startedAt: 50, onTime: true,
  congregation: 'solo', place: 'home', points: 10,
};

test('re-logging updates one prayer without adding points or changing original timing', () => {
  const saved = upsertRecord([original], {
    ...original, completedAt: 1000, startedAt: 900,
    congregation: 'jamaah', place: 'masjid', points: 42, jumuah: true,
  }, 1100);
  assert.equal(saved.result, 'updated');
  assert.equal(saved.records.length, 1);
  assert.equal(saved.records[0].points, 42);
  assert.equal(saved.records[0].completedAt, 100);
  assert.equal(saved.records[0].startedAt, 50);
  assert.equal(saved.records[0].congregation, 'jamaah');
  assert.equal(saved.records[0].jumuah, true);
  assert.equal(original.points, 10);
});

test('updating a late prayer cannot turn it into an on-time reward', () => {
  const saved = upsertRecord([{ ...original, onTime: false, points: 0 }], {
    ...original, onTime: true, points: 42,
  }, 200);
  assert.equal(saved.records[0].onTime, false);
  assert.equal(saved.records[0].points, 0);
});

test('repeated rest activation creates one open interval and can be closed', () => {
  const once = toggleRest([], true, 10);
  const twice = toggleRest(once, true, 20);
  assert.deepEqual(twice, [{ start: 10, end: null }]);
  assert.deepEqual(toggleRest(twice, false, 30), [{ start: 10, end: 30 }]);
  assert.deepEqual(once, [{ start: 10, end: null }]);
});

test('rest overlap respects exact boundaries', () => {
  const rest = [{ start: 10, end: 20 }];
  assert.equal(overlapsRest(rest, 20, 30, 100), false);
  assert.equal(overlapsRest(rest, 0, 10, 100), false);
  assert.equal(overlapsRest(rest, 15, 30, 100), true);
  assert.equal(overlapsRest([{ start: 10, end: null }], 15, 30, 25), true);
});

test('deduplication preserves distinct prayers, legacy focus history, and closed rest periods', () => {
  assert.equal(dedupeRecords([original, original, { ...original, id: '2026-12-07:asr', prayer: 'asr' }]).length, 2);
  assert.equal(dedupeFocusLog([
    { at: 1, minutes: 5, session: 1 }, { at: 2, minutes: 5, session: 1 },
    { at: 3, minutes: 5 }, { at: 4, minutes: 5 },
  ]).length, 3);
  assert.deepEqual(normalizeRest([
    { start: 1, end: 2 }, { start: 3, end: null }, { start: 4, end: null },
  ]), [{ start: 1, end: 2 }, { start: 3, end: null }]);
});

test('overpass parser rejects ban/error/remark payloads instead of returning empty', () => {
  assert.throws(() => parseOverpassMosques({ error: 'You are permanently banned from overpass-api.de' }, -6.2, 106.8), /Overpass error/);
  assert.throws(() => parseOverpassMosques({ remark: 'runtime error: Query timed out' }, -6.2, 106.8), /Overpass remark/);
  assert.throws(() => parseOverpassMosques({}, -6.2, 106.8), /missing elements/);
});

test('overpass parser deduplicates, handles way centers, and sorts by distance', () => {
  const list = parseOverpassMosques({
    elements: [
      { type: 'node', id: 2, lat: -6.215, lon: 106.8456, tags: { name: 'Masjid Far' } },
      { type: 'way', id: 1, center: { lat: -6.209, lon: 106.8456 }, tags: { name: 'Musholla Near' } },
      { type: 'way', id: 1, center: { lat: -6.209, lon: 106.8456 }, tags: { name: 'Musholla Near' } },
      { type: 'node', id: 3, tags: { name: 'No Coords' } },
    ],
  }, -6.2088, 106.8456);
  assert.equal(list.length, 2);
  assert.equal(list[0].name, 'Musholla Near');
  assert.equal(list[1].name, 'Masjid Far');
  assert.ok(list[0].distance < list[1].distance);
});

test('overpass query includes building=mosque and musholla/surau patterns', () => {
  const q = buildOverpassQuery(-6.2088, 106.8456, 2000);
  assert.match(q, /"building"="mosque"/);
  assert.match(q, /musholla/i);
  assert.match(q, /surau/i);
  assert.match(q, /around:2000,-6\.2088,106\.8456/);
});

test('mergePersistedSettings strips retired demo keys from legacy storage', () => {
  const merged = mergePersistedSettings(
    { lang: 'en', theme: 'dark', onboarded: false },
    { lang: 'id', statsMode: 'sample', fridayPreview: true, onboarded: true },
  );
  assert.equal(merged.lang, 'id');
  assert.equal(merged.onboarded, true);
  assert.equal('statsMode' in merged, false);
  assert.equal('fridayPreview' in merged, false);
});

test('selectActiveWindow returns null on empty or stale schedule and matches overnight Isha-to-Fajr', () => {
  const now = 1_700_000_000_000;
  assert.equal(selectActiveWindow([], now, now), null);
  const windows = [
    { key: 'isha', start: now - 3600_000, end: now + 5 * 3600_000 },
  ];
  assert.equal(selectActiveWindow(windows, null, now), null);
  assert.equal(selectActiveWindow(windows, now - 25 * 3600_000, now)?.key, 'isha'); // old sync still valid
  assert.equal(selectActiveWindow(windows, now - 1000, now)?.key, 'isha');
  assert.equal(selectActiveWindow(windows, now - 1000, now + 6 * 3600_000), null);
});

test('inferMethodForCoords picks regional calculation authorities', () => {
  assert.equal(inferMethodForCoords(-6.2088, 106.8456), 20); // Jakarta -> KEMENAG
  assert.equal(inferMethodForCoords(3.139, 101.6869), 17);   // Kuala Lumpur -> JAKIM
  assert.equal(inferMethodForCoords(1.3521, 103.8198), 11);  // Singapore -> MUIS
  assert.equal(inferMethodForCoords(21.4225, 39.8262), 4);   // Makkah -> Umm al-Qura
  assert.equal(inferMethodForCoords(40.7128, -74.006), 2);   // New York -> ISNA
  assert.equal(inferMethodForCoords(51.5072, -0.1276), 3);   // London -> MWL
});

test('filterPendingNativeWindows excludes already-prayed windows so apps unblock after check-in', () => {
  const windows = [
    { dayKey: '2026-12-09', prayer: 'maghrib', start: 1000, end: 2000 },
    { dayKey: '2026-12-09', prayer: 'isha', start: 2000, end: 3000 },
  ];
  const pending = filterPendingNativeWindows(windows, [{ id: '2026-12-09:isha' }]);
  assert.equal(pending.length, 1);
  assert.equal(pending[0].key, 'maghrib');
  assert.deepEqual(
    filterPendingNativeWindows(windows, [{ id: '2026-12-09:maghrib' }, { id: '2026-12-09:isha' }]),
    [],
  );
});

test('buildMultiDayWindows spans days and chains Isha to the next Fajr', () => {
  const H = 3600_000;
  const day = (dateKey, base) => ({ dateKey, times: { fajr: base + 5 * H, sunrise: base + 6 * H, dhuhr: base + 12 * H, asr: base + 15 * H, maghrib: base + 18 * H, isha: base + 19 * H } });
  const w = buildMultiDayWindows([day('d1', 0), day('d2', 24 * H)]);
  assert.equal(w.length, 10);
  const isha1 = w.find((x) => x.dayKey === 'd1' && x.prayer === 'isha');
  assert.equal(isha1.end, 24 * H + 5 * H);
  assert.equal(w.find((x) => x.dayKey === 'd2' && x.prayer === 'isha').end, 24 * H + 5 * H + 24 * H);
  assert.equal(selectActiveWindow(w.map((x) => ({ key: x.prayer, start: x.start, end: x.end })), 1, 24 * H + 13 * H)?.key, 'dhuhr');
});

// ---- timing engine ----
const M = 60000;
const ADHAN = 1_000_000_000_000;
const END = ADHAN + 180 * M;
const ct = (min, extra = {}) => classifyTiming({ adhan: ADHAN, windowEnd: END, startedAt: ADHAN + min * M, congregation: 'solo', place: 'home', ...extra });
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} != ${b}`);

test('classifyTiming table: 0/5/15/30/30.01/120 minutes', () => {
  const rows = [[0, 1, 'first'], [5, 0.85, 'first'], [15, 0.55, 'onTime'], [30, 0.1, 'onTime'], [30.01, 0, 'late'], [120, 0, 'late']];
  for (const [min, factor, timing] of rows) {
    const r = ct(min);
    near(r.timingFactor, factor);
    assert.equal(r.timing, timing, `min ${min}`);
    near(r.delayMin, min);
  }
});

test('classifyTiming clamps negative delay to 0', () => {
  const r = ct(-3);
  assert.equal(r.delayMin, 0);
  assert.equal(r.timingFactor, 1);
});

test('Isha 19:00 logged at 21:00 is late with factor 0', () => {
  const a = Date.UTC(2026, 11, 7, 19, 0);
  const r = classifyTiming({ adhan: a, windowEnd: a + 600 * M, startedAt: a + 120 * M, congregation: 'solo', place: 'home' });
  assert.equal(r.timing, 'late');
  assert.equal(r.timingFactor, 0);
  assert.equal(r.delayMin, 120);
});

test('short window scales the 30 minutes over the window length', () => {
  const short = (min) => classifyTiming({ adhan: ADHAN, windowEnd: ADHAN + 10 * M, startedAt: ADHAN + min * M, congregation: 'solo', place: 'home' });
  near(short(0).timingFactor, 1);
  near(short(5).timingFactor, 0.55);
  assert.ok(Math.abs(short(10 - 0.001).timingFactor - 0.1) < 1e-3);
  assert.equal(short(10).timing, 'late'); // at window end: outside
  assert.equal(short(10).timingFactor, 0);
});

test('masjid + jamaah keeps factor 1 inside the window, not after it', () => {
  const m = { congregation: 'jamaah', place: 'masjid' };
  const r = ct(25, m);
  assert.equal(r.timingFactor, 1);
  assert.equal(r.timing, 'onTime');
  assert.equal(ct(2, m).timing, 'first');
  const out = ct(181, m);
  assert.equal(out.timingFactor, 0);
  assert.equal(out.timing, 'late');
  assert.ok(ct(25, { congregation: 'jamaah', place: 'home' }).timingFactor < 1);
});

test('jumuah keeps factor 1 inside the window', () => {
  assert.equal(ct(20, { jumuah: true }).timingFactor, 1);
  assert.equal(ct(20, { jumuah: true }).timing, 'onTime');
  assert.equal(ct(200, { jumuah: true }).timingFactor, 0);
});

test('migration marks old records engineVersion 1, shown as prayed, points kept', () => {
  const [m] = migrateRecords([original]);
  assert.equal(m.engineVersion, 1);
  assert.equal(m.points, 10);
  assert.equal(recordKind(m), 'prayed');
  assert.equal(isAtTheCall(m), false);
  const v2 = { ...original, engineVersion: 2, timing: 'first' };
  assert.equal(migrateRecords([v2])[0], v2);
  assert.equal(isAtTheCall(v2), true);
  assert.equal(isAtTheCall({ ...v2, timing: 'late' }), false);
  assert.equal(isAtTheCall({ ...v2, timing: 'logged' }), false);
});

test('re-check-in never recomputes stored timing', () => {
  const v2 = { ...original, engineVersion: 2, timing: 'late', timingFactor: 0, delayMin: 45, onTime: false, points: 0 };
  const saved = upsertRecord([v2], { ...v2, timing: 'first', timingFactor: 1, delayMin: 0, engineVersion: 2, onTime: true, points: 40 }, 500);
  const r = saved.records[0];
  assert.equal(r.timing, 'late');
  assert.equal(r.timingFactor, 0);
  assert.equal(r.delayMin, 45);
  assert.equal(r.points, 0);
});

test('shiftDayKey is timezone independent', () => {
  assert.equal(shiftDayKey('2026-03-01', -1), '2026-02-28');
  assert.equal(shiftDayKey('2026-12-31', 1), '2027-01-01');
});

test('streak: 30-min-late (any timing) prayers keep the streak', () => {
  const loggedKeys = new Set(['2026-12-07', '2026-12-06', '2026-12-05']);
  assert.equal(computeStreak({ todayKey: '2026-12-07', firstKey: '2026-12-01', loggedKeys, restKeys: new Set() }), 3);
});

test('streak: rest days are protected, today without record does not break', () => {
  const base = { firstKey: '2026-12-01', loggedKeys: new Set(['2026-12-06', '2026-12-04']) };
  assert.equal(computeStreak({ ...base, todayKey: '2026-12-07', restKeys: new Set(['2026-12-05']) }), 2);
  assert.equal(computeStreak({ ...base, todayKey: '2026-12-07', restKeys: new Set() }), 1);
  // a prayer logged on a rest day still counts
  assert.equal(computeStreak({ ...base, todayKey: '2026-12-07', restKeys: new Set(['2026-12-06']) }), 1);
});

test('streak uses record dayKey from another timezone (today key ahead of device)', () => {
  // Record logged in a UTC+14 place (dayKey 12-08) while todayKey from the same civil clock is 12-08.
  const loggedKeys = new Set(['2026-12-08', '2026-12-07']);
  assert.equal(computeStreak({ todayKey: '2026-12-08', firstKey: '2026-12-07', loggedKeys, restKeys: new Set() }), 2);
  // firstKey earlier than device first-use is irrelevant; a key before firstKey stops the walk
  assert.equal(computeStreak({ todayKey: '2026-12-08', firstKey: '2026-12-08', loggedKeys, restKeys: new Set() }), 1);
});

test('callMinutesLeft counts down the 30-minute span, shortens for short windows, null outside', () => {
  const M = 60000;
  assert.equal(callMinutesLeft(0, 120 * M, -1), null);
  assert.equal(callMinutesLeft(0, 120 * M, 0), 30);
  assert.equal(callMinutesLeft(0, 120 * M, 10 * M + 1), 20);
  assert.equal(callMinutesLeft(0, 120 * M, 30 * M), null);
  assert.equal(callMinutesLeft(0, 20 * M, 5 * M), 15);
  assert.equal(callMinutesLeft(NaN, 20 * M, 5 * M), null);
});

test('buildMultiDayWindows skips windows with unknown times', () => {
  const H = 3600_000;
  const d = { dateKey: 'd', times: { fajr: 5 * H, sunrise: 6 * H, dhuhr: NaN, asr: 15 * H, maghrib: 18 * H, isha: 19 * H } };
  const w = buildMultiDayWindows([d]);
  assert.equal(w.some((x) => x.prayer === 'dhuhr'), false);
  assert.equal(w.some((x) => x.prayer === 'asr'), true);
});

test('scorePrayer follows the agreed table (timing x jamaah + place bonus only with timing credit)', () => {
  const brother = (f, cong, place) => scorePrayer({ timingFactor: f, congregation: cong, place, gender: 'brother' }).points;
  assert.equal(brother(1, 'solo', 'home'), 10);
  assert.equal(brother(0.85, 'solo', 'home'), 8.5);
  assert.equal(brother(0.1, 'solo', 'home'), 1);
  assert.equal(brother(1, 'jamaah', 'home'), 27);
  assert.equal(brother(0.55, 'jamaah', 'home'), 14.9);
  assert.equal(brother(0.55, 'jamaah', 'masjid'), 29.9);
  assert.equal(brother(0, 'jamaah', 'masjid'), 0); // prayed, no timing credit, no bonus
  assert.equal(scorePrayer({ timingFactor: 1, congregation: 'solo', place: 'home', gender: 'sister' }).points, 25);
  assert.equal(scorePrayer({ timingFactor: 1, congregation: 'solo', place: 'masjid', gender: 'sister' }).points, 10);
});
