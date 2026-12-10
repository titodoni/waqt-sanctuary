import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { DHIKR, SCRIPTURE } from '../lib/scriptureData.ts';
import { scriptureLines } from '../lib/scripture.ts';

const snap = JSON.parse(readFileSync(new URL('../../../../design/copy/scripture-snapshot.json', import.meta.url), 'utf8'));
const HADITH = new Set(['muslim85c', 'muslim482']);
const QURAN = { nisa103: ['4:103'], jumuah9: ['62:9'], muminun1: ['23:1', '23:2'] };
const BISM = 4; // words of bismillah api.alquran.cloud prepends to 23:1

test('snapshot records timestamp and URLs', () => {
  assert.ok(!Number.isNaN(Date.parse(snap.retrievedAt)));
  for (const v of Object.values(snap.quran)) for (const e of Object.values(v)) assert.match(e.url, /^https:\/\//);
  for (const h of Object.values(snap.hadith)) for (const e of Object.values(h)) assert.match(e.url, /^https:\/\//);
});

test('every entry has Arabic, translations, labels and editions (no empty strings)', () => {
  for (const [id, s] of Object.entries(SCRIPTURE)) {
    for (const v of [s.ar, s.ref, s.tr.en, s.tr.id, s.tr.ms, s.source.en, s.source.id, s.source.ms, s.source.ar, s.edition.en, s.edition.id, s.edition.ms, s.edition.ar]) {
      assert.ok(typeof v === 'string' && v.trim().length > 0, `${id} has an empty field`);
    }
    assert.match(s.ref, /^[0-9]+[a-z]?$|^[0-9:–]+$/, `${id} ref must use Western digits`);
    assert.equal(s.arabic, s.ar);
    assert.equal(s.meaning.ar, '');
  }
});

test('Quran Arabic and translations equal the fetched snapshot', () => {
  for (const [id, keys] of Object.entries(QURAN)) {
    const s = SCRIPTURE[id];
    const pick = (lang) => keys.map((k) => snap.quran[k][lang].text);
    const ar = pick('ar').map((t, i) => (keys[i] === '23:1' ? t.split(' ').slice(BISM).join(' ') : t));
    assert.equal(s.ar, ar.join('\n'), `${id} ar`);
    assert.equal(s.tr.en, pick('en').join(' '), `${id} en`);
    assert.equal(s.tr.id, pick('id').join(' '), `${id} id`);
    assert.equal(s.tr.ms, pick('ms').join(' '), `${id} ms`);
    assert.match(s.edition.en, /en\.sahih/);
    assert.match(s.edition.id, /Kemenag/);
    assert.match(s.edition.ms, /ms\.basmeih/);
  }
});

test('hadith text is a contiguous slice of the fetched edition; Malay falls back to labelled English', () => {
  for (const id of HADITH) {
    const s = SCRIPTURE[id];
    const h = snap.hadith[id];
    assert.ok(h.ar.text.includes(s.ar), `${id} ar`);
    assert.ok(h.en.text.includes(s.tr.en), `${id} en`);
    assert.ok(h.id.text.includes(s.tr.id), `${id} id`);
    assert.equal(s.tr.ms, s.tr.en, `${id} ms falls back to English edition`);
    assert.equal(s.trFrom?.ms, 'en');
    assert.match(s.source.ms, /English/);
    assert.match(s.edition.ms, /No Malay edition/);
  }
});

const norm = (t) => t.replace(/[\u064b-\u065f\u0670]/g, '');

test('Muslim 85c Arabic carries the narration wording "on its time" and English is not "early"', () => {
  assert.ok(norm(SCRIPTURE.muslim85c.ar).includes(norm('الصلاة على وقتها')));
  assert.match(SCRIPTURE.muslim85c.tr.en, /Prayer at its proper time/);
  assert.doesNotMatch(SCRIPTURE.muslim85c.tr.en, /early/i);
  assert.ok(!('bukhari527' in SCRIPTURE));
});

// Expected opening phrase of each hadith's Arabic, and the collection + API hadithnumber + printed number the ref must match.
const EXPECT = {
  muslim85c: { start: 'سَأَلْتُ رَسُولَ اللَّهِ', coll: 'muslim', n: 254, label: /^(Sahih Muslim|HR\. Muslim) 85c$/, ar: 'صحيح مسلم 85c' },
  muslim482: { start: 'أَقْرَبُ مَا يَكُونُ الْعَبْدُ', coll: 'muslim', n: 1083, label: /^(Sahih Muslim|HR\. Muslim) 482$/, ar: 'صحيح مسلم 482' },
};

test('hadith ref label matches the collection and number in the snapshot URL, and Arabic starts with the expected phrase', () => {
  for (const [id, x] of Object.entries(EXPECT)) {
    const s = SCRIPTURE[id];
    assert.ok(norm(s.ar).startsWith(norm(x.start)), `${id} Arabic starts with expected phrase`);
    for (const lang of ['ar', 'en', 'id']) {
      assert.ok(snap.hadith[id][lang].url.includes(`-${x.coll}/${x.n}.json`) || snap.hadith[id][lang].url.includes(`-${x.coll}.min.json`), `${id} ${lang} url`);
    }
    assert.match(s.source.en, x.label);
    assert.match(s.source.id, x.label);
    assert.match(s.source.ms, /^Sahih Muslim (85c|482) · English translation$/);
    assert.equal(s.source.ar, x.ar);
    assert.ok(snap.hadith[id].ar.edition.includes(`hadithnumber ${x.n}`), `${id} snapshot hadithnumber`);
    // the printed number in the label must be what the API reports as arabicnumber (85c = 85.03; 482 = 482)
    const an = /arabicnumber ([0-9.]+)/.exec(snap.hadith[id].ar.edition)?.[1];
    const label = s.ref;
    if (label === '85c') assert.equal(an, '85.03');
    else assert.equal(an, label);
  }
});

test('dhikr Arabic is a slice of Sahih Muslim 591 (ara-muslim)', () => {
  const t = snap.hadith.muslim591.ar.text;
  assert.ok(t.includes(DHIKR.istighfar));
  assert.ok(t.includes(DHIKR.salam));
  assert.equal(DHIKR.ref, '591');
});

test('display rule: AR shows no translation; EN/ID/MS show their own', () => {
  for (const s of Object.values(SCRIPTURE)) {
    assert.deepEqual(scriptureLines(s, 'ar'), []);
    assert.deepEqual(scriptureLines(s, 'en'), [s.tr.en]);
    assert.deepEqual(scriptureLines(s, 'id'), [s.tr.id]);
    assert.deepEqual(scriptureLines(s, 'ms'), [s.tr.ms]);
  }
});

test('Surah label wording per language', () => {
  assert.equal(SCRIPTURE.nisa103.source.id, "QS. An-Nisa' 4:103");
  assert.equal(SCRIPTURE.nisa103.source.ms, "Surah An-Nisa' 4:103");
});
