#!/usr/bin/env node
// Re-runnable copy applier. Reads /home/tito/buiildgood/design/copy/{en,id,ms,ar}.json and applies:
//  - app dictionary keys in artifacts/waqt/lib/i18n.ts (en/enX/id/idX/ms/msX/ar/arX) by exact key
//  - Android strings in WaqtStrings.java and res/values*/strings.xml
//  - product-owner overrides (OVERRIDES / RULES below), which beat the writer files
//  - mockup stats keys -> lib/i18n.pending.json (not imported)
// Idempotent. Usage: node scripts/apply-copy.mjs [--dry]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const APP = path.join(ROOT, 'artifacts/waqt');
const COPY = process.env.COPY_DIR || path.resolve(ROOT, '../design/copy');
const TS = path.join(APP, 'lib/i18n.ts');
const JAVA = path.join(APP, 'android/app/src/main/java/dev/waqt/app/WaqtStrings.java');
const RES = path.join(APP, 'android/app/src/main/res');
const DRY = process.argv.includes('--dry');
const LANGS = ['en', 'id', 'ms', 'ar'];

const warns = [];
const warn = (m) => warns.push(m);
const stats = Object.fromEntries(LANGS.map((l) => [l, { applied: 0, same: 0, added: 0, skipped: 0, java: 0, plural: 0 }]));

const json = Object.fromEntries(LANGS.map((l) => [l, JSON.parse(fs.readFileSync(path.join(COPY, `${l}.json`), 'utf8'))]));
let ts = fs.readFileSync(TS, 'utf8');
let java = fs.readFileSync(JAVA, 'utf8');

// ---------- TS dictionary helpers ----------
const BLOCK_NAMES = { en: ['en', 'enX'], id: ['id', 'idX'], ms: ['ms', 'msX'], ar: ['ar', 'arX'] };
const VAL = String.raw`('(?:[^'\\]|\\[\s\S])*'|"(?:[^"\\]|\\[\s\S])*")`;
function blockRange(name) {
  const m = new RegExp(String.raw`^const ${name}(?:: \w+)? = \{\n`, 'm').exec(ts);
  if (!m) throw new Error('block not found ' + name);
  const start = m.index + m[0].length;
  const end = ts.indexOf('\n};', start);
  return [start, end];
}
function unq(lit) {
  const q = lit[0];
  const body = lit.slice(1, -1);
  return body.replace(/\\([\s\S])/g, (_, c) => (c === 'n' ? '\n' : c === 't' ? '\t' : c));
}
function q(s) {
  // single-quoted TS literal
  return "'" + s.replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\n/g, '\\n') + "'";
}
function keyRe(key) { return new RegExp(String.raw`(^|[\s,{])(${key}):\s*${VAL}`, 'm'); }
function getEntry(lang, key) {
  for (const name of [...BLOCK_NAMES[lang]].reverse()) {
    const [s, e] = blockRange(name);
    const seg = ts.slice(s, e);
    const m = keyRe(key).exec(seg);
    if (m) return { name, value: unq(m[3]) };
  }
  return null;
}
function getValue(lang, key) { const e = getEntry(lang, key); return e ? e.value : undefined; }
function setValue(lang, key, val) {
  let hit = 0;
  for (const name of BLOCK_NAMES[lang]) {
    const [s, e] = blockRange(name);
    const seg = ts.slice(s, e);
    const re = keyRe(key);
    const m = re.exec(seg);
    if (!m) continue;
    const from = s + m.index + m[1].length;
    const to = s + m.index + m[0].length;
    ts = ts.slice(0, from) + `${key}: ${q(val)}` + ts.slice(to);
    hit++;
  }
  return hit;
}
function addKey(lang, key, val) {
  const name = BLOCK_NAMES[lang][1];
  const [, e] = blockRange(name);
  ts = ts.slice(0, e) + `\n  ${key}: ${q(val)},` + ts.slice(e);
}
const ph = (s) => new Set((s.match(/\{[A-Za-z_]+\}/g) || []));
const eqSet = (a, b) => a.size === b.size && [...a].every((x) => b.has(x));
const subset = (a, b) => [...a].every((x) => b.has(x));

// ---------- Phase 1: app dictionary ----------
const isNative = (k) => /^(android\.|java[.:]|WaqtStrings)/.test(k);
const isMock = (k) => /^(mk_|mockup)/.test(k);
const enNew = {}; // final English per key (for placeholder checks)
for (const [k, v] of Object.entries(json.en)) if (k !== '_meta' && typeof v.new === 'string') enNew[k] = v.new;
const PLURALS = {}; // ar plural forms: key_cat -> text
const deferred = [];
const pending = Object.fromEntries(LANGS.map((l) => [l, {}]));

for (const lang of LANGS) {
  for (const [key, ent] of Object.entries(json[lang])) {
    if (key === '_meta') continue;
    if (isNative(key)) continue;
    if (isMock(key)) {
      const sk = key.replace(/^mockup\.stats\./, 'mk_s_').replace(/^mk_s_/, 'mk_s_');
      if (/^(mk_s_|mockup\.stats\.)/.test(key)) pending[lang][sk] = ent.new;
      continue;
    }
    const cur = getEntry(lang, key);
    const enRef = enNew[key] ?? getValue('en', key);
    if (ent.new && typeof ent.new === 'object' && !Array.isArray(ent.new)) {
      // plural object (ar)
      if (lang !== 'ar') { warn(`${lang}.${key}: object value ignored`); stats[lang].skipped++; continue; }
      const forms = ent.new;
      const refPh = ph(enRef ?? ent.en ?? '');
      let ok = true;
      for (const [cat, txt] of Object.entries(forms)) {
        if (!subset(ph(txt), refPh.size ? refPh : ph(txt))) { warn(`ar.${key}_${cat}: placeholder mismatch`); ok = false; }
      }
      if (!ok) { stats[lang].skipped++; continue; }
      for (const [cat, txt] of Object.entries(forms)) PLURALS[`${key}_${cat}`] = txt;
      const plain = forms.other ?? forms.many;
      if (cur) setValue(lang, key, plain); else warn(`ar.${key}: plural key not in dictionary`);
      stats[lang].plural++;
      continue;
    }
    if (typeof ent.new !== 'string') { stats[lang].skipped++; continue; }
    if (cur && ent.old != null && ent.old !== cur.value && ent.old !== ent.new) {
      { const cv = cur.value, nv = ent.new, ov = ent.old; deferred.push(() => { if (cv !== nv && cv !== xform(lang, nv)) warn(`${lang}.${key}: old mismatch (current "${cv.slice(0, 50)}" vs old "${String(ov).slice(0, 50)}")`); }); }
    }
    if (enRef != null && lang !== 'en' && !eqSet(ph(ent.new), ph(enRef))) {
      warn(`${lang}.${key}: placeholders ${[...ph(ent.new)]} != en ${[...ph(enRef)]}; skipped`);
      stats[lang].skipped++; continue;
    }
    if (!cur) {
      // not present: add only if app code references it
      stats[lang].skipped++; warn(`${lang}.${key}: not in i18n.ts, not added`);
      continue;
    }
    if (cur.value === ent.new) { stats[lang].same++; continue; }
    setValue(lang, key, ent.new);
    stats[lang].applied++;
  }
}

// ---------- Phase 2: product-owner overrides ----------
// [lang, key] -> value. Plain-string overrides; applied after writer files.
const GUARD = 'waqt. Prayer Guard';
const OVERRIDES = [
  ['ms', 'dayRest', 'Hari uzur · tidak dikira'],
  ['ms', 'restBadge', 'Mod uzur · rentak terpelihara'], // avoids doubled "uzur" after the rest-word rule
];
// Regex rules over every string value of a language (idempotent). [lang, regex, replacement, note]
const RULES = [
  ['id', /\bLaki-laki\b/g, 'Ikhwan', 'brother label'],
  ['id', /\bPerempuan\b/g, 'Akhwat', 'sister label'],
  ['id', /\bSyuruk\b/g, 'Syuruq', 'sunrise'],
  ['ms', /\bSyuruk\b/g, 'Syuruq', 'sunrise'],
  ['id', /\b[Ss]halat\b/g, (m) => (m[0] === 'S' ? 'Salat' : 'salat'), 'salat spelling'],
  ['id', /\b[Ss]holat\b/g, (m) => (m[0] === 'S' ? 'Salat' : 'salat'), 'salat spelling'],
  ['id', /\b[Aa]dzan\b/g, (m) => (m[0] === 'A' ? 'Azan' : 'azan'), 'azan spelling'],
  ['id', /Ka(?:[’‘']|a)?bah/g, 'Ka’bah', 'Ka’bah'],
  ['ms', /Ka(?:[’‘']|a)?bah/g, 'Ka’bah', 'Ka’bah'],
  ['id', /\bistirahat\b/g, 'uzur', 'uzur (rest)'],
  ['ms', /\brehat\b/g, 'uzur', 'uzur (rest)'],
];
const GUARD_RES = [
  // any localized name for the guard -> Latin brand name
  /(?:waqt\.\s*)?Prayer Guard/g,
  /(?:Penjaga Salat|Penjaga Solat|Pengawal Solat|Pengawal Salat|Penjaga Shalat|حارس الصلاة|Waqt Guard)(?:\s*waqt\.)?/g,
];
const RESTWORD = {
  // rest/excused mode wording: keep "uzur" in ID and MS (user-facing mode name only)
  id: [[/\bmode istirahat\b/gi, (m) => (m[0] === 'M' ? 'Mode uzur' : 'mode uzur')], [/\bhari istirahat\b/gi, (m) => (m[0] === 'H' ? 'Hari uzur' : 'hari uzur')]],
  ms: [[/\bmod rehat\b/gi, (m) => (m[0] === 'M' ? 'Mod uzur' : 'mod uzur')], [/\bhari rehat\b/gi, (m) => (m[0] === 'H' ? 'Hari uzur' : 'hari uzur')]],
};
const overrideLog = {};
function bump(tag) { overrideLog[tag] = (overrideLog[tag] || 0) + 1; }
function xform(lang, v0, count = false) {
  const bumpIf = (t) => { if (count) bump(t); };
  let v = v0;
    for (const [l, re, rep, note] of RULES) if (l === lang && re.test(v)) { re.lastIndex = 0; v = v.replace(re, rep); bumpIf(`${lang}:${note}`); }
    for (const [re, rep] of RESTWORD[lang] || []) if (re.test(v)) { re.lastIndex = 0; v = v.replace(re, rep); bumpIf(`${lang}:uzur`); }
    // guard name: normalise to the Latin brand (only strings that mention a guard)
    if (/Prayer Guard|Penjaga Sal|Penjaga Sol|Pengawal|حارس|Waqt Guard/.test(v)) {
      let w = v;
      w = w.replace(/\u2066?waqt\.\s*Prayer Guard\u2069?/g, '§G§');
      w = w.replace(/(?:Penjaga Salat|Penjaga Solat|Pengawal Solat|Penjaga Shalat|حارس الصلاة|Waqt Guard)(?:\s*waqt\.)?/g, '§G§');
      w = w.replace(/\bPrayer Guard\b/g, '§G§');
      w = w.replace(/§G§/g, GUARD);
      if (w !== v) { v = w; bumpIf(`${lang}:guard`); }
    }
  return v;
}
function allKeys(lang) {
  const keys = new Set();
  for (const name of BLOCK_NAMES[lang]) {
    const [s, e] = blockRange(name);
    for (const m of ts.slice(s, e).matchAll(new RegExp(String.raw`(?:^|[\s,{])([A-Za-z_]\w*):\s*${VAL}`, 'gm'))) keys.add(m[1]);
  }
  return [...keys];
}
for (const lang of LANGS) {
  for (const key of allKeys(lang)) {
    const v0 = getValue(lang, key);
    if (v0 == null) continue;
    if (/^(arabic)$/.test(key)) continue;
    const v = xform(lang, v0, true);
    if (v !== v0) setValue(lang, key, v);
  }
}

// ms spreads `...id`, so any key without its own Malay value shows Indonesian. Give these their own value.
const MS_FILL = {
  gpsTag: 'GPS', radius: 'Jejari', close: 'Tutup', beginKhushu: 'Mulakan Khusyuk', cancel: 'Batal', khushu: 'Khusyuk',
  timer: 'Pemasa', qibla: 'Kiblat', back: 'Kembali', heading: 'Arah {d}°', sensorSource: 'Kompas telefon',
  indexEarned: 'Skor +{n}', muhasabah: 'Muhasabah', onTime: 'tepat waktu', themeDark: 'Obsidian', themeLight: 'Alabaster',
};
let msFilled = 0;
for (const [k, v] of Object.entries(MS_FILL)) {
  if (getValue('ms', k) === undefined) {
    const [, e] = blockRange('ms');
    ts = ts.slice(0, e) + `\n  ${k}: ${q(v)},` + ts.slice(e);
    msFilled++;
  }
}
deferred.forEach((f) => f());
for (const [lang, key, val] of OVERRIDES) setValue(lang, key, val);
// LRM before leading "+" in ar (indexEarned)
{
  const v = getValue('ar', 'indexEarned');
  if (v && /^\+/.test(v) && !v.startsWith('\u200E')) { setValue('ar', 'indexEarned', '\u200E' + v); bump('ar:LRM'); }
}
// Arabic: Western digits only (never touch SCRIPTURE Arabic text; convert references only)
const AI = '٠١٢٣٤٥٦٧٨٩';
const toW = (s) => s.replace(/[٠-٩]/g, (d) => String(AI.indexOf(d))).replace(/٫/g, '.').replace(/٬/g, ',');
for (const key of allKeys('ar')) {
  const v = getValue('ar', key);
  if (v && /[٠-٩٫٬]/.test(v)) { setValue('ar', key, toW(v)); bump('ar:digits'); }
}
ts = ts.replace(/(source: \{[^\n]*ar: ')([^'\n]*)(')/g, (m, a, b, c) => (/[٠-٩]/.test(b) ? (bump('ar:digits-scripture-ref'), a + toW(b) + c) : m));
ts = ts.replace(/(ar: ')(صحيح مسلم [٠-٩]+)(')/g, (m, a, b, c) => (bump('ar:digits-dhikr-ref'), a + toW(b) + c));

// ---------- Plural table + makeT/tp wiring (idempotent) ----------
{
  const marker = '/* ---------- ar plural forms (generated by scripts/apply-copy.mjs) ---------- */';
  const entries = Object.entries(PLURALS);
  const body = entries.length
    ? `${marker}\nconst AR_PLURALS: Record<string, string> = {\n${entries.map(([k, v]) => `  ${k}: ${q(v)},`).join('\n')}\n};\n/* ---------- end ar plural forms ---------- */\n`
    : '';
  const re = new RegExp(`${marker.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}[\\s\\S]*?/\\* ---------- end ar plural forms ---------- \\*/\\n`);
  if (re.test(ts)) ts = ts.replace(re, body);
  else if (body) ts = ts.replace('const DICTS: Record<Lang', body + '\nconst DICTS: Record<Lang');
  if (!/export function makeTp\(/.test(ts)) {
    ts = ts.replace(/export function makeT\(lang: Lang\): TFn \{[\s\S]*?\n\}\n/, `/** Arabic plural category without Intl (Hermes-safe): zero, one, two, few (3-10), many (11-99), other. */
export function arPluralCategory(n: number): 'zero' | 'one' | 'two' | 'few' | 'many' | 'other' {
  if (!Number.isInteger(n)) return 'other';
  if (n === 0) return 'zero';
  if (n === 1) return 'one';
  if (n === 2) return 'two';
  const r = n % 100;
  if (r >= 3 && r <= 10) return 'few';
  if (r >= 11) return 'many';
  return 'other';
}

const BIDI_BRAND = /waqt\\./g;

export function makeT(lang: Lang): TFn {
  const d = DICTS[lang] ?? en;
  return (key, vars) => {
    let s = d[key] || EN_ALL[key];
    if (lang === 'ar') s = s.replace(BIDI_BRAND, '\\u2066waqt.\\u2069');
    if (vars) for (const k of Object.keys(vars)) s = s.split(\`{\${k}}\`).join(String(vars[k]));
    return s;
  };
}

/** Count-aware lookup. Arabic uses <key>_<category> forms when present; other languages use the plain key. */
export function makeTp(lang: Lang): TpFn {
  const t = makeT(lang);
  return (key: AnyKey, count: number, vars?: Record<string, string | number>): string => {
    if (lang === 'ar') {
      const cat = arPluralCategory(count);
      const form = AR_PLURALS_LOOKUP[\`\${key}_\${cat}\`] ?? AR_PLURALS_LOOKUP[\`\${key}_other\`];
      if (form !== undefined) {
        let s = form.replace(BIDI_BRAND, '\\u2066waqt.\\u2069');
        if (vars) for (const k of Object.keys(vars)) s = s.split(\`{\${k}}\`).join(String(vars[k]));
        return s;
      }
    }
    return t(key, vars);
  };
}
`);
    ts = ts.replace('export type TFn =', `export type TpFn = (key: AnyKey, count: number, vars?: Record<string, string | number>) => string;\nconst AR_PLURALS_LOOKUP: Record<string, string> = typeof AR_PLURALS !== 'undefined' ? AR_PLURALS : {};\nexport type TFn =`);
  }
}

// ---------- Phase 3: Android ----------
const NATIVE_FN = {
  'badge.khushu': ['badge', 'k'], 'badge(khushu)': ['badge', 'k'], 'badge.pause': ['badge', 'p'],
  'subtitle.khushu': ['subtitle', 'k'], 'subtitle.pre': ['subtitle', 'p'], 'subtitle.default': ['subtitle', 'p'],
  'surah.khushu': ['surahLabel', 'k'], 'surah.pre': ['surahLabel', 'p'],
  durationLabel: ['durationLabel'], minChip: ['minChip'], enterPrayerBtn: ['enterPrayerBtn'],
  plusFiveBtn: ['plusFiveBtn'], finishedBtn: ['finishedBtn'], finishBtn: ['finishedBtn'],
  holdSnoozeBtn: ['holdSnoozeBtn'], keepHoldingBtn: ['keepHoldingBtn'], keepHolding: ['keepHoldingBtn'],
  testToast: ['testToast'], notifTitle: ['notifTitle'], notifBody: ['notifBody'],
  reminderTitle: ['reminderTitle'], prayerStartTitle: ['reminderTitle'],
  'reminderTitle.unknown': ['reminderTitle', 'unknown'],
  reminderBody: ['reminderBody'], prayerStartBody: ['reminderBody'],
  reminderChannel: ['reminderChannelName'], reminderChannelName: ['reminderChannelName'],
  accessibility_service_description: ['@xml'],
};
const jq = (s) => '"' + s.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n').replace(/[\u200E\u2066\u2069]/g, (c) => '\\u' + c.charCodeAt(0).toString(16).toUpperCase().padStart(4, '0')) + '"';
const PVAR = { enterPrayerBtn: 'mins', minChip: 'mins', testToast: 'seconds', reminderTitle: 'n' };
function toExpr(fn, text) {
  const v = PVAR[fn];
  if (fn === 'keepHoldingBtn') return 'String.format(Locale.US, ' + jq(text.replace(/\{s\}/g, '%.1f')) + ', remSec)';
  const parts = text.split(/(\{[A-Za-z_]+\}|%d)/).filter((x) => x !== '');
  if (!parts.some((p) => /^(\{|%d)/.test(p))) return jq(text);
  return parts.map((p) => (/^(\{[A-Za-z_]+\}|%d)$/.test(p) ? v : jq(p))).join(' + ');
}
function methodRange(fn) {
  const m = new RegExp(String.raw`    public static String ${fn}\([^)]*\) \{\n`).exec(java);
  if (!m) return null;
  const start = m.index;
  const end = java.indexOf('\n    }\n', m.index) + 7;
  return [start, end];
}
const LIT = String.raw`"(?:[^"\\]|\\.)*"`;
const javaApplied = new Set();
function applyJava(lang, fn, variant, text) {
  const r = methodRange(fn);
  if (!r) { warn(`java ${lang}.${fn}: method not found`); return false; }
  let [s, e] = r;
  let body = java.slice(s, e);
  const label = lang === 'en' ? 'default:' : `case "${lang}":`;
  let at = body.lastIndexOf(label);
  if (at < 0) { warn(`java ${lang}.${fn}: section ${label} not found`); return false; }
  let nxt = body.slice(at + label.length).search(/\n\s+(case "|default:)|\n    }\n/);
  const secEnd = nxt < 0 ? body.length : at + label.length + nxt;
  let sec = body.slice(at, secEnd);
  let out;
  if (variant === 'k' || variant === 'p') {
    const off = label.length;
    const lits = [...sec.slice(off).matchAll(new RegExp(LIT, 'g'))].map((x) => Object.assign([x[0]], { index: x.index + off }));
    const lit = lits[variant === 'k' ? 0 : 1];
    if (!lit) { warn(`java ${lang}.${fn}.${variant}: literal not found`); return false; }
    out = sec.slice(0, lit.index) + jq(text) + sec.slice(lit.index + lit[0].length);
  } else if (variant === 'unknown') {
    return true; // handled by dedicated block below
  } else {
    const m = /return ([\s\S]*?);\s*$/m.exec(sec) || /return ([\s\S]*?);/.exec(sec);
    const rm = /return /.exec(sec);
    if (!rm) { warn(`java ${lang}.${fn}: return not found`); return false; }
    const from = rm.index + 7;
    const semi = sec.indexOf(';', findExprEnd(sec, from));
    out = sec.slice(0, from) + toExpr(fn, text) + sec.slice(semi);
  }
  java = java.slice(0, s) + body.slice(0, at) + out + body.slice(secEnd) + java.slice(e);
  return true;
}
function findExprEnd(sec, from) {
  // skip string literals so ';' inside text is not mistaken for end
  let i = from;
  while (i < sec.length) {
    const c = sec[i];
    if (c === '"') { i++; while (sec[i] !== '"') { if (sec[i] === '\\') i++; i++; } i++; continue; }
    if (c === ';') return i;
    i++;
  }
  return i;
}

const xmlTargets = {}; // lang -> text
const unknownFallback = {};
for (const lang of LANGS) {
  for (const [key, ent] of Object.entries(json[lang])) {
    if (!isNative(key)) continue;
    const short = key.replace(/^(android\.|java\.|java:|WaqtStrings\.java:)/, '');
    if (/^(verse\.)/.test(short)) { stats[lang].skipped++; continue; }
    const map = NATIVE_FN[short];
    if (!map) { warn(`native ${lang}.${key}: no mapping, skipped`); stats[lang].skipped++; continue; }
    const [fn, variant] = map;
    if (fn === '@xml') { xmlTargets[lang] = ent.new; continue; }
    if (variant === 'unknown') { unknownFallback[lang] = ent.new; continue; }
    if (typeof ent.new === 'object' && !Array.isArray(ent.new)) continue; // plural: dedicated block
    if (typeof ent.new !== 'string') { stats[lang].skipped++; continue; }
    if (short === 'surah.pre' || short === 'surah.khushu') {
      // keep references plain; isolate the numeric ref in Arabic (LRI ... PDI)
      if (lang === 'ar') { if (!/\u2066/.test(ent.new)) ent.new = ent.new.replace(/(\d+:\d+(?:–\d+)?)/, '\u2066$1\u2069'); }
      else { stats[lang].skipped++; continue; } // en/id/ms only differ by typographic apostrophe in scripture labels; leave
    }
    if (short === 'plusFiveBtn' && lang === 'ar' && !ent.new.startsWith('\u200E')) ent.new = '\u200E' + ent.new;
    // override: guard name in notification title
    if (short === 'notifTitle') {
      ent.new = { en: GUARD + ' is on', id: GUARD + ' aktif', ms: GUARD + ' aktif', ar: '\u2066' + GUARD + '\u2069 يعمل' }[lang];
    }
    if (applyJava(lang, fn, variant, ent.new)) { stats[lang].java++; javaApplied.add(`${lang}.${fn}`); }
  }
}
// test toast: Arabic plural helper
{
  const ar = json.ar['android.testToast']?.new;
  if (ar && typeof ar === 'object') {
    const r = methodRange('testToast');
    let body = java.slice(r[0], r[1]);
    const at = body.indexOf('case "ar":');
    const secEnd = at + body.slice(at).search(/\n\s+default:/);
    const f = (c) => toExpr('testToast', ar[c] ?? ar.other);
    const repl = `case "ar": return arPlural(seconds,\n                    ${f('zero')}, ${f('one')}, ${f('two')},\n                    ${f('few')}, ${f('many')}, ${f('other')});`;
    java = java.slice(0, r[0]) + body.slice(0, at) + repl + body.slice(secEnd) + java.slice(r[1]);
    stats.ar.java++;
  }
}
if (!/static String arPlural\(/.test(java)) {
  java = java.replace('    public static boolean isRtl(', `    /** Arabic plural selection: zero, one, two, few (3-10), many (11-99), other. */
    static String arPlural(int n, String zero, String one, String two, String few, String many, String other) {
        int c = n % 100;
        if (n == 0 && zero != null) return zero;
        if (n == 1) return one;
        if (n == 2) return two;
        if (c >= 3 && c <= 10) return few;
        if (c >= 11) return many;
        return other;
    }

    public static boolean isRtl(`);
}
// reminderTitle fallback for unknown prayer (avoids "Waktu Waktu Salat telah tiba")
{
  const fb = { en: 'It\u2019s time to pray', id: 'Waktu salat sudah masuk', ms: 'Masuk waktu solat', ar: unknownFallback.ar || 'حان وقت الصلاة' };
  const r = methodRange('reminderTitle');
  let body = java.slice(r[0], r[1]);
  if (!/isKnownPrayer\(key\)/.test(body)) {
    body = body.replace(/(public static String reminderTitle\([^)]*\) \{\n)/, `$1        if (!isKnownPrayer(key)) {
            switch (normLang(lang)) {
                case "id": return ${jq(fb.id)};
                case "ms": return ${jq(fb.ms)};
                case "ar": return ${jq(fb.ar)};
                default: return ${jq(fb.en)};
            }
        }
`);
    java = java.slice(0, r[0]) + body + java.slice(r[1]);
    if (!/boolean isKnownPrayer/.test(java)) java = java.replace('    public static String prayerName(', `    private static boolean isKnownPrayer(String key) {
        String k = key != null ? key.toLowerCase(Locale.US) : "";
        return k.equals("fajr") || k.equals("dhuhr") || k.equals("asr") || k.equals("maghrib") || k.equals("isha");
    }

    public static String prayerName(`);
    stats.ar.java++;
  }
}

// ---------- strings.xml ----------
const xmlEsc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/'/g, "\\'").replace(/"/g, '\\"');
function writeXml(lang, text) {
  const dir = path.join(RES, lang === 'en' ? 'values' : `values-${lang === 'id' ? 'in' : lang === 'ms' ? 'ms' : lang}`);
  const file = path.join(dir, 'strings.xml');
  const line = `  <string name="accessibility_service_description">${xmlEsc(text)}</string>`;
  if (fs.existsSync(file)) {
    let x = fs.readFileSync(file, 'utf8');
    x = x.replace(/ {2}<string name="accessibility_service_description">[\s\S]*?<\/string>/, line);
    if (!DRY) fs.writeFileSync(file, x);
  } else {
    if (!DRY) { fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(file, `<resources>\n${line}\n</resources>\n`); }
  }
}
for (const [lang, text] of Object.entries(xmlTargets)) if (typeof text === 'string') { writeXml(lang, text); stats[lang].java++; }


// ---------- coverage gaps: English rewrites that a language file did not rewrite ----------
const changedKeys = (l) => new Set(Object.entries(json[l]).filter(([k, v]) => k !== '_meta' && !isNative(k) && !isMock(k) && JSON.stringify(v.new) !== JSON.stringify(v.old)).map(([k]) => k));
const gaps = {};
for (const l of ['id', 'ms', 'ar']) { const c = changedKeys(l); gaps[l] = [...changedKeys('en')].filter((k) => !c.has(k)).sort(); }

// ---------- write ----------
if (!DRY) {
  fs.writeFileSync(TS, ts);
  fs.writeFileSync(JAVA, java);
  fs.writeFileSync(path.join(ROOT, 'scripts/copy-gaps.json'), JSON.stringify(gaps, null, 2) + '\n');
  const flat = {};
  for (const l of LANGS) for (const [k, v] of Object.entries(pending[l])) (flat[k] ||= {})[l] = v;
  fs.writeFileSync(path.join(APP, 'lib/i18n.pending.json'), JSON.stringify({ _note: 'Stats v2 / mockup copy, not imported by the app. Generated by scripts/apply-copy.mjs.', keys: flat }, null, 2) + '\n');
}
console.log(`apply-copy ${DRY ? '(dry run) ' : ''}summary`);
for (const l of LANGS) console.log(`  ${l}: applied ${stats[l].applied}, unchanged ${stats[l].same}, plural ${stats[l].plural}, native ${stats[l].java}, skipped ${stats[l].skipped}`);
console.log('  overrides:', JSON.stringify(overrideLog));
console.log(`  ms keys filled (were inheriting Indonesian): ${msFilled} this run`);
console.log(`  pending keys: ${Object.keys(pending.en).length} en / ${Object.keys(pending.id).length} id / ${Object.keys(pending.ms).length} ms / ${Object.keys(pending.ar).length} ar`);
console.log(`  gaps (en rewritten, no rewrite in lang file; see scripts/copy-gaps.json): id ${gaps.id.length}, ms ${gaps.ms.length}, ar ${gaps.ar.length}`);
console.log(`  warnings: ${warns.length}`);
for (const w of warns) console.log('   !', w);
