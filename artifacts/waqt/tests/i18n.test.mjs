import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { arPluralCategory, makeT, makeTp } from '../lib/i18n.ts';

// i18n.ts keeps its dictionaries private, so extract them from the source text.
const src = fs.readFileSync(new URL('../lib/i18n.ts', import.meta.url), 'utf8');
const VAL = String.raw`('(?:[^'\\]|\\[\s\S])*'|"(?:[^"\\]|\\[\s\S])*")`;
function block(name) {
  const m = new RegExp(String.raw`^const ${name}(?:: \w+)? = \{\n`, 'm').exec(src);
  assert.ok(m, `block ${name}`);
  const start = m.index + m[0].length;
  return src.slice(start, src.indexOf('\n};', start));
}
function parse(name) {
  const out = {};
  for (const m of block(name).matchAll(new RegExp(String.raw`(?:^|[\s,{])([A-Za-z_]\w*):\s*${VAL}`, 'gm'))) {
    out[m[1]] = m[2].slice(1, -1).replace(/\\([\s\S])/g, (_, c) => (c === 'n' ? '\n' : c));
  }
  return out;
}
const D = {
  en: { ...parse('en'), ...parse('enX') },
  id: { ...parse('id'), ...parse('idX') },
  ms: { ...parse('ms'), ...parse('msX') },
  ar: { ...parse('ar'), ...parse('arX') },
};
const ph = (s) => [...new Set(s.match(/\{[A-Za-z_]+\}/g) || [])].sort().join(',');
const langs = ['id', 'ms', 'ar'];
const keys = Object.keys(D.en);

test('dictionaries are non-trivial', () => {
  assert.ok(keys.length > 300, `only ${keys.length} en keys parsed`);
});

test('every English key exists in id, ms, ar', () => {
  for (const l of langs) {
    const missing = keys.filter((k) => !(k in D[l]));
    assert.deepEqual(missing, [], `${l} missing: ${missing.join(', ')}`);
  }
});

test('{placeholders} are identical across the four languages', () => {
  const bad = [];
  for (const k of keys) for (const l of langs) if (k in D[l] && ph(D[l][k]) !== ph(D.en[k])) bad.push(`${l}.${k}: [${ph(D[l][k])}] vs en [${ph(D.en[k])}]`);
  assert.deepEqual(bad, []);
});

test('Arabic uses Western digits only', () => {
  const bad = Object.entries(D.ar).filter(([, v]) => /[\u0660-\u0669\u06F0-\u06F9\u066B\u066C]/.test(v)).map(([k]) => k);
  assert.deepEqual(bad, []);
  assert.doesNotMatch(src, /[\u0660-\u0669\u06F0-\u06F9]/, 'Arabic-Indic digit left in i18n.ts');
});

test('Malay has no common Indonesian leftovers', () => {
  const banned = /\b(bisa|banget|kamu|kamu[a-z]*|nggak|enggak|tidak ada|tunda|menunda|ponsel|salat)\b/i;
  const bad = Object.entries(D.ms).filter(([, v]) => banned.test(v)).map(([k, v]) => `${k}: ${v}`);
  assert.deepEqual(bad, []);
});

test('Prayer Guard is always named "waqt. Prayer Guard"', () => {
  for (const l of ['en', ...langs]) {
    const bad = Object.entries(D[l]).filter(([, v]) => /Prayer Guard/.test(v) && !/waqt\. Prayer Guard/.test(v)).map(([k]) => k);
    assert.deepEqual(bad, [], `${l}`);
    const old = Object.entries(D[l]).filter(([, v]) => /Penjaga Sal|Penjaga Sol|Pengawal|حارس|Waqt Guard/.test(v)).map(([k]) => k);
    assert.deepEqual(old, [], `${l} old guard name`);
  }
});

test('banned English wording', () => {
  const bad = Object.entries(D.en).filter(([, v]) => /Lock In & Pray|blocker/i.test(v)).map(([k]) => k);
  assert.deepEqual(bad, []);
});

test('product-owner overrides', () => {
  assert.equal(D.id.brother, 'Ikhwan');
  assert.equal(D.id.sister, 'Akhwat');
  assert.ok(!Object.values(D.id).some((v) => /\bLaki-laki\b|\bPerempuan\b/.test(v)));
  assert.ok(/uzur/i.test(D.id.restMode) && /uzur/i.test(D.ms.restMode));
  assert.ok(!Object.values(D.id).some((v) => /\bSyuruk\b|\b[Ss]halat\b|\b[Aa]dzan\b/.test(v)));
  assert.ok(!Object.values(D.ms).some((v) => /\bSyuruk\b|Kaabah/.test(v)));
});

test('no exclamation marks or em dashes in changed copy', () => {
  for (const l of ['en', ...langs]) {
    const bad = Object.entries(D[l]).filter(([k, v]) => k !== 'noneShort' && /—|!/.test(v)).map(([k]) => k);
    assert.deepEqual(bad, [], l);
  }
});

test('Arabic plural categories', () => {
  const cat = [0, 1, 2, 3, 10, 11, 99, 100, 101, 102, 103].map(arPluralCategory);
  assert.deepEqual(cat, ['zero', 'one', 'two', 'few', 'few', 'many', 'many', 'other', 'other', 'other', 'few']);
});

test('tp picks the Arabic form and falls back to t() elsewhere', () => {
  const tp = makeTp('ar');
  assert.match(tp('streak', 1, { n: 1 }), /يوم واحد/);
  assert.match(tp('streak', 2, { n: 2 }), /يومين/);
  assert.match(tp('streak', 5, { n: 5 }), /5 أيام/);
  assert.match(tp('streak', 12, { n: 12 }), /12 يومًا/);
  assert.equal(makeTp('en')('streak', 3, { n: 3 }), makeT('en')('streak', { n: 3 }));
});

test('Arabic output isolates the brand name', () => {
  const t = makeT('ar');
  assert.ok(t('obVisualA11y').includes('\u2066waqt.\u2069'));
  assert.ok(!makeT('en')('obVisualA11y').includes('\u2066'));
});
