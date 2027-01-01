import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CURATED_PRAYER_AYAHS,
  JUMUAH_AYAH,
  formatHadeethEncAttribution,
  formatQuranEncAttribution,
  pickNextUnseen,
  recordSeen,
} from '../lib/islamicRotation.ts';

test('curated ayah pool has at least 15 distinct prayer verses (3+ days without repeat)', () => {
  assert.ok(CURATED_PRAYER_AYAHS.length >= 15);
  const ids = new Set(CURATED_PRAYER_AYAHS.map((a) => a.id));
  assert.equal(ids.size, CURATED_PRAYER_AYAHS.length);
  assert.equal(JUMUAH_AYAH.sura, 62);
  assert.equal(JUMUAH_AYAH.aya, 9);
});

test('pickNextUnseen never repeats any verse across 2 full days (10 consecutive prayers)', () => {
  let history = [];
  const picked = [];
  for (let i = 0; i < 10; i++) {
    const next = pickNextUnseen(CURATED_PRAYER_AYAHS, history, () => 0);
    assert.ok(next);
    assert.ok(!picked.includes(next.id), `repeated ${next.id} on prayer #${i + 1}`);
    picked.push(next.id);
    history = recordSeen(history, next.id, 14);
  }
  assert.equal(new Set(picked).size, 10);
});

test('pickNextUnseen wraps gracefully without immediate back-to-back repeats once pool is exhausted', () => {
  const small = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
  const history = ['a', 'b', 'c'];
  // Excludes most recent 2 ('b', 'c'), so only 'a' is eligible
  const next = pickNextUnseen(small, history, () => 0);
  assert.equal(next?.id, 'a');
});

test('recordSeen deduplicates and caps history at maxHistory', () => {
  let h = ['a', 'b', 'c'];
  h = recordSeen(h, 'a', 3);
  assert.deepEqual(h, ['b', 'c', 'a']);
  h = recordSeen(h, 'd', 3);
  assert.deepEqual(h, ['c', 'a', 'd']);
});

test('QuranEnc attribution includes name, version, and Sumber: QuranEnc.com', () => {
  assert.equal(
    formatQuranEncAttribution('Kementerian Agama', '1.0.1', 'id'),
    "Terjemahan makna Al-Qur'an: Kementerian Agama, versi 1.0.1. Sumber: QuranEnc.com",
  );
  assert.equal(
    formatQuranEncAttribution('Sabiq Company', '1.1.3', 'id'),
    "Terjemahan makna Al-Qur'an: Sabiq Company, versi 1.1.3. Sumber: QuranEnc.com",
  );
  assert.equal(
    formatQuranEncAttribution('Rowwad Translation Center', '1.0.22', 'en'),
    "Qur'an meaning translation: Rowwad Translation Center, v1.0.22. Source: QuranEnc.com",
  );
});

test('HadeethEnc attribution includes narrator/publisher and Sumber: HadeethEnc.com', () => {
  assert.equal(
    formatHadeethEncAttribution('HR. Muslim', 'id'),
    'HR. Muslim. Sumber: HadeethEnc.com',
  );
  assert.equal(
    formatHadeethEncAttribution('', 'id'),
    'Sumber: HadeethEnc.com',
  );
  assert.equal(
    formatHadeethEncAttribution('Narrated by Muslim', 'en'),
    'Narrated by Muslim. Source: HadeethEnc.com',
  );
});
