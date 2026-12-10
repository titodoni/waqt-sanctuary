import assert from 'node:assert/strict';
import test from 'node:test';
import { buildOverpassQuery, classifyPlaceKind, parseOverpassMosques } from '../lib/overpass.ts';

test('classifyPlaceKind: tag forms that mean musholla', () => {
  assert.equal(classifyPlaceKind({ amenity: 'prayer_room' }), 'musholla');
  assert.equal(classifyPlaceKind({ room: 'prayer' }), 'musholla');
  assert.equal(classifyPlaceKind({ building: 'musalla' }), 'musholla');
  assert.equal(classifyPlaceKind({ building: 'prayer_room' }), 'musholla');
});

test('classifyPlaceKind: name forms that mean musholla', () => {
  for (const name of ['Musholla Al-Ikhlas', 'Mushola RT 05', 'Musala An-Nur', 'Musalla X', 'Mushalla Y', 'Surau Taman Desa', 'Langgar Kidul', 'Airport Prayer Room', 'مصلى المطار']) {
    assert.equal(classifyPlaceKind({ amenity: 'place_of_worship', name }), 'musholla', name);
  }
  assert.equal(classifyPlaceKind({ name: 'X', alt_name: 'Surau X' }), 'musholla');
  assert.equal(classifyPlaceKind({ name: 'X', 'name:id': 'Musala X' }), 'musholla');
  assert.equal(classifyPlaceKind({ name: 'X', 'name:ms': 'Surau X' }), 'musholla');
});

test('classifyPlaceKind: masjid by default', () => {
  assert.equal(classifyPlaceKind({ amenity: 'place_of_worship', religion: 'muslim', name: 'Masjid Istiqlal' }), 'masjid');
  assert.equal(classifyPlaceKind({ building: 'mosque' }), 'masjid');
  assert.equal(classifyPlaceKind({ name: 'مسجد الحرام' }), 'masjid');
  assert.equal(classifyPlaceKind({}), 'masjid');
  assert.equal(classifyPlaceKind(undefined), 'masjid');
});

test('parseOverpassMosques sets kind and keeps tags', () => {
  const list = parseOverpassMosques({
    elements: [
      { type: 'node', id: 1, lat: -6.209, lon: 106.8456, tags: { amenity: 'prayer_room' } },
      { type: 'way', id: 2, center: { lat: -6.21, lon: 106.8456 }, tags: { building: 'mosque', name: 'Masjid Raya' } },
      { type: 'node', id: 3, lat: -6.211, lon: 106.8456 },
    ],
  }, -6.2088, 106.8456);
  assert.deepEqual(list.map((m) => m.kind), ['musholla', 'masjid', 'masjid']);
  assert.equal(list[0].name, null);
  assert.equal(list[1].tags.building, 'mosque');
  assert.deepEqual(list[2].tags, {});
});

test('query covers prayer rooms, building tags and name keys on any element', () => {
  const q = buildOverpassQuery(-6.2088, 106.8456, 1000);
  assert.match(q, /"amenity"="prayer_room"/);
  assert.match(q, /"building"="mosque"/);
  assert.match(q, /"building"~"\^\(musalla\|prayer_room\)\$"/);
  assert.match(q, /"room"="prayer"/);
  for (const k of ['name', 'alt_name', 'name:id', 'name:ms']) assert.match(q, new RegExp(`\\["${k}"~"`));
  assert.match(q, /langgar/);
  assert.match(q, /مصلى/);
  assert.match(q, /\["religion"="muslim"\]/);
  assert.match(q, /\[timeout:15\]/);
});
