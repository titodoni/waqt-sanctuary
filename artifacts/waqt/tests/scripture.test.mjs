import assert from 'node:assert/strict';
import test from 'node:test';
import { scriptureLines } from '../lib/scripture.ts';

const verse = { meaning: { en: 'E', id: 'I', ms: 'M', ar: 'A' } };

test('only the app-language translation is returned', () => {
  assert.deepEqual(scriptureLines(verse, 'en'), ['E']);
  assert.deepEqual(scriptureLines(verse, 'id'), ['I']);
  assert.deepEqual(scriptureLines(verse, 'ms'), ['M']);
});

test('arabic renders no translation', () => {
  assert.deepEqual(scriptureLines(verse, 'ar'), []);
});
