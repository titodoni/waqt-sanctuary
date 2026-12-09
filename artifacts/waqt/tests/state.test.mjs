import assert from 'node:assert/strict';
import test from 'node:test';
import { dedupeFocusLog, dedupeRecords, filterPendingNativeWindows, mergePersistedSettings, normalizeRest, overlapsRest, selectActiveWindow, buildMultiDayWindows, toggleRest, upsertRecord } from '../lib/state.ts';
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
