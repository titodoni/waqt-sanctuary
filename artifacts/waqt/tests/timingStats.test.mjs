import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildWeek, dayRun, dedupe, earnedMilestones, fajrAtCallRun, lampKind, mergeEarned, nextDuePrayer,
  pickHero, pickNextStep, recordMinutes, remindersAllOff, shiftKey, weekFacts,
} from '../lib/timingStats.ts';

const TODAY = '2026-12-10';
const day = (back) => shiftKey(TODAY, -back);
let n = 0;
const rec = (back, prayer, delayMin, extra = {}) => {
  const timing = extra.timing ?? (delayMin <= 5 ? 'first' : delayMin <= 30 ? 'onTime' : 'late');
  return { id: `${day(back)}:${prayer}:${n++}`, dayKey: day(back), prayer, congregation: null, place: null, engineVersion: 2, timing, delayMin, ...extra };
};
const legacy = (back, prayer, extra = {}) => ({ id: `${day(back)}:${prayer}`, dayKey: day(back), prayer, congregation: null, place: null, engineVersion: 1, ...extra });
const week = (records, rest = []) => buildWeek(records, new Set(rest.map(day)), TODAY);
const facts = (records, rest = []) => weekFacts(week(records, rest), records);
const hero = (records, o = {}) => {
  const rest = new Set((o.rest ?? []).map(day));
  const f = weekFacts(buildWeek(records, rest, TODAY), records);
  return pickHero({
    facts: f, restToday: rest.has(TODAY), prayedToday: records.filter((r) => r.dayKey === TODAY).length,
    fajrRun: fajrAtCallRun(records, rest, TODAY), dayRun: dayRun(records, rest, TODAY),
  });
};

test('shiftKey is timezone independent', () => {
  assert.equal(shiftKey('2026-03-01', -1), '2026-02-28');
  assert.equal(shiftKey('2026-12-31', 1), '2027-01-01');
});

test('lampKind: late, logged and legacy are all just prayed', () => {
  assert.equal(lampKind(rec(0, 'fajr', 3)), 'first');
  assert.equal(lampKind(rec(0, 'fajr', 5)), 'first');
  assert.equal(lampKind(rec(0, 'fajr', 12)), 'near');
  assert.equal(lampKind(rec(0, 'fajr', 45)), 'later');
  assert.equal(lampKind(rec(0, 'fajr', null, { timing: 'logged' })), 'later');
  assert.equal(lampKind(legacy(0, 'fajr')), 'later');
  // A legacy record carrying a stray timing field is still not "at the call".
  assert.equal(lampKind(legacy(0, 'fajr', { timing: 'first', delayMin: 1 })), 'later');
});

test('recordMinutes only for real measured delays', () => {
  assert.equal(recordMinutes(rec(0, 'asr', 4.4)), 4);
  assert.equal(recordMinutes(rec(0, 'asr', 0)), 0);
  assert.equal(recordMinutes(rec(0, 'asr', 40)), 40);
  assert.equal(recordMinutes(rec(0, 'asr', null, { timing: 'logged' })), null);
  assert.equal(recordMinutes(rec(0, 'asr', 3, { timing: 'logged' })), null);
  assert.equal(recordMinutes(legacy(0, 'asr', { delayMin: 3 })), null);
  assert.equal(recordMinutes(rec(0, 'asr', Number.NaN)), null);
});

test('dedupe keeps the first record per id', () => {
  const a = { ...rec(0, 'fajr', 2), id: 'x' };
  const b = { ...rec(0, 'fajr', 20), id: 'x' };
  assert.deepEqual(dedupe([a, b]), [a]);
});

test('empty: 7 days x 5 empty lamps, nothing invented', () => {
  const w = week([]);
  assert.equal(w.length, 7);
  assert.equal(w[6].dayKey, TODAY);
  assert.equal(w[6].isToday, true);
  assert.ok(w.every((d) => d.cells.length === 5 && d.cells.every((c) => c.state === 'empty')));
  const f = facts([]);
  assert.equal(f.total, 0);
  assert.equal(f.closest, null);
  assert.equal(f.steady, null);
  assert.equal(f.later, null);
  assert.equal(f.hasTogether, false);
  assert.equal(f.legacyOnly, false);
});

test('buildWeek groups by dayKey, not by time; older days fall outside', () => {
  const recs = [rec(0, 'fajr', 2), rec(6, 'isha', 10), rec(7, 'isha', 10)];
  const w = week(recs);
  assert.equal(w[6].cells[0].state, 'first');
  assert.equal(w[0].dayKey, day(6));
  assert.equal(w[0].cells[4].state, 'near');
  assert.equal(facts(recs).total, 2);
});

test('rest day: empty cells show rest, real records still show their lamp', () => {
  const recs = [rec(0, 'dhuhr', 2)];
  const w = week(recs, [0]);
  assert.equal(w[6].rest, true);
  assert.equal(w[6].cells[0].state, 'rest');
  assert.equal(w[6].cells[1].state, 'first');
  assert.equal(w[5].rest, false);
  assert.equal(w[5].cells[0].state, 'empty');
});

test('late and logged are shown as prayed, with minutes only when measured', () => {
  const w = week([rec(1, 'asr', 50), rec(1, 'isha', null, { timing: 'logged' }), legacy(1, 'fajr')]);
  const d = w[5];
  assert.equal(d.cells[2].state, 'later');
  assert.equal(d.cells[2].minutes, 50);
  assert.equal(d.cells[4].state, 'later');
  assert.equal(d.cells[4].minutes, null);
  assert.equal(d.cells[4].retro, true);
  assert.equal(d.cells[0].state, 'later');
  assert.equal(d.cells[0].retro, false);
});

test('week facts: close counts first + near only, rest excluded from total', () => {
  const recs = [rec(0, 'fajr', 2), rec(0, 'dhuhr', 14), rec(1, 'asr', 50), rec(1, 'maghrib', null, { timing: 'logged' })];
  const f = facts(recs, [2]);
  assert.equal(f.total, 4);
  assert.equal(f.close, 2);
  assert.equal(f.legacyOnly, false);
});

test('closest: minimum measured delay, ties go to the most recent day, logged ignored', () => {
  const recs = [rec(3, 'fajr', 1), rec(1, 'asr', 1), rec(2, 'dhuhr', 6), rec(0, 'isha', null, { timing: 'logged' })];
  const c = facts(recs).closest;
  assert.deepEqual(c, { minutes: 1, dayKey: day(1), prayer: 'asr' });
  assert.equal(facts([rec(0, 'isha', null, { timing: 'logged' }), legacy(0, 'fajr')]).closest, null);
  assert.equal(facts([rec(0, 'fajr', 0)]).closest.minutes, 0);
});

test('together and place counts come from stored choices only', () => {
  const recs = [
    rec(0, 'fajr', 2, { congregation: 'jamaah', place: 'masjid' }),
    rec(1, 'dhuhr', 3, { congregation: 'solo', place: 'home' }),
    rec(2, 'asr', 3, { congregation: 'jamaah', place: 'home' }),
    rec(3, 'isha', 3),
  ];
  const f = facts(recs);
  assert.equal(f.jamaah, 2);
  assert.equal(f.masjid, 1);
  assert.equal(f.home, 2);
  assert.equal(f.hasTogether, true);
  assert.equal(facts([rec(0, 'fajr', 2)]).hasTogether, false);
});

test('rhythm: needs 3 at-the-call records for one prayer this week', () => {
  assert.equal(facts([rec(0, 'fajr', 1), rec(1, 'fajr', 2)]).steady, null);
  const recs = [rec(0, 'fajr', 1), rec(1, 'fajr', 2), rec(2, 'fajr', 3), rec(0, 'asr', 1), rec(1, 'asr', 2), rec(3, 'asr', 2), rec(4, 'asr', 4)];
  assert.deepEqual(facts(recs).steady, { prayer: 'asr', n: 4 });
  // soon-after prayers are not "at the call"
  assert.equal(facts([rec(0, 'fajr', 12), rec(1, 'fajr', 12), rec(2, 'fajr', 12)]).steady, null);
});

test('later prayer for the reminder card needs >= 3 late in the week', () => {
  const two = [rec(0, 'dhuhr', 60), rec(1, 'dhuhr', 60)];
  assert.equal(facts(two).later, null);
  const three = [...two, rec(2, 'dhuhr', 60), rec(2, 'asr', 60)];
  assert.deepEqual(facts(three).later, { prayer: 'dhuhr', n: 3 });
  // legacy and logged never count as late
  assert.equal(facts([legacy(0, 'isha'), legacy(1, 'isha'), legacy(2, 'isha')]).later, null);
});

test('headline picker: new user', () => {
  const h = hero([]);
  assert.equal(h.key, 'new');
  assert.equal(h.cheer.key, 'new');
});

test('headline picker: records only before this week is still the honest empty state', () => {
  assert.equal(hero([rec(20, 'fajr', 2)]).key, 'new');
});

test('headline picker: rest today with nothing prayed', () => {
  const h = hero([], { rest: [0] });
  assert.equal(h.key, 'rest');
  assert.equal(h.cheer.key, 'rest');
  // prayed on a rest day: normal sentence
  assert.equal(hero([rec(0, 'fajr', 2)], { rest: [0] }).key, 'full');
});

test('headline picker: legacy-only uses the plain count', () => {
  const h = hero([legacy(0, 'fajr'), legacy(1, 'dhuhr'), legacy(2, 'asr')]);
  assert.equal(h.key, 'legacy');
  assert.equal(h.total, 3);
  assert.equal(h.cheer.key, 'legacy');
});

test('headline picker: fewer than 3 records still gets a true sentence', () => {
  const h = hero([rec(0, 'fajr', 2), rec(0, 'dhuhr', 40)]);
  assert.equal(h.key, 'full');
  assert.equal(h.close, 1);
  assert.equal(h.total, 2);
});

test('headline picker: cheer is Fajr run first, then day run, else none', () => {
  const fajr3 = [rec(0, 'fajr', 1), rec(1, 'fajr', 1), rec(2, 'fajr', 2)];
  assert.deepEqual(hero(fajr3).cheer, { key: 'fajr', n: 3 });
  const days2 = [rec(0, 'dhuhr', 20), rec(1, 'dhuhr', 20)];
  assert.deepEqual(hero(days2).cheer, { key: 'days', n: 2 });
  assert.equal(hero([rec(0, 'dhuhr', 20)]).cheer, null);
  assert.equal(hero([rec(0, 'dhuhr', 20), rec(2, 'dhuhr', 20)]).cheer, null);
});

test('runs: today unfolding never breaks; rest skips Fajr run and counts for day run', () => {
  const recs = [rec(1, 'fajr', 1), rec(2, 'fajr', 1), rec(3, 'fajr', 1)];
  const none = new Set();
  assert.equal(fajrAtCallRun(recs, none, TODAY), 3);
  assert.equal(dayRun(recs, none, TODAY), 3);
  // rest day in the middle: fajr run is not broken, day run counts it
  const rest = new Set([day(2)]);
  const recs2 = [rec(1, 'fajr', 1), rec(3, 'fajr', 1), rec(4, 'fajr', 1)];
  assert.equal(fajrAtCallRun(recs2, rest, TODAY), 3);
  assert.equal(dayRun(recs2, rest, TODAY), 4);
  // a gap breaks
  assert.equal(fajrAtCallRun([rec(0, 'fajr', 1), rec(2, 'fajr', 1)], none, TODAY), 1);
  // soon-after Fajr is not "at the call"
  assert.equal(fajrAtCallRun([rec(0, 'fajr', 12), rec(1, 'fajr', 12)], none, TODAY), 0);
});

test('next step: insight needs real data, never invented', () => {
  const none = facts([]);
  assert.deepEqual(pickNextStep({ facts: none, restToday: false, remindersOff: true, isNew: true }), { id: 'remNew' });
  assert.equal(pickNextStep({ facts: none, restToday: false, remindersOff: false, isNew: true }), null);
  // unknown reminder state (not native Android): omit
  assert.equal(pickNextStep({ facts: none, restToday: false, remindersOff: null, isNew: true }), null);
  // rest day: omit
  assert.equal(pickNextStep({ facts: none, restToday: true, remindersOff: true, isNew: true }), null);
  const late = facts([rec(0, 'asr', 60), rec(1, 'asr', 60), rec(2, 'asr', 60)]);
  assert.deepEqual(pickNextStep({ facts: late, restToday: false, remindersOff: true, isNew: false }), { id: 'rem', prayer: 'asr' });
  assert.equal(pickNextStep({ facts: late, restToday: false, remindersOff: false, isNew: false }), null);
  const few = facts([rec(0, 'asr', 60), rec(1, 'asr', 60)]);
  assert.equal(pickNextStep({ facts: few, restToday: false, remindersOff: true, isNew: false }), null);
  // legacy-only: info only, even when reminder state is unknown
  const leg = facts([legacy(0, 'fajr')]);
  assert.deepEqual(pickNextStep({ facts: leg, restToday: false, remindersOff: null, isNew: false }), { id: 'legacy' });
});

test('remindersAllOff', () => {
  assert.equal(remindersAllOff(null), null);
  assert.equal(remindersAllOff(undefined), null);
  assert.equal(remindersAllOff({ fajr: false, dhuhr: false, asr: false, maghrib: false, isha: false }), true);
  assert.equal(remindersAllOff({ fajr: false, dhuhr: true, asr: false, maghrib: false, isha: false }), false);
});

test('milestones: earned over all history with the day first earned', () => {
  assert.deepEqual(earnedMilestones([], new Set()), {});
  assert.deepEqual(earnedMilestones([legacy(0, 'fajr')], new Set()), {});
  const m1 = earnedMilestones([rec(40, 'asr', 3), rec(2, 'asr', 3)], new Set());
  assert.equal(m1.first, day(40));
  assert.equal(m1.days7, undefined);
  assert.equal(m1.fajr3, undefined);

  const seven = [10, 9, 8, 7, 6, 5, 4].map((b) => rec(b, 'dhuhr', 20));
  const m2 = earnedMilestones(seven, new Set());
  assert.equal(m2.days7, day(4));
  assert.equal(m2.first, undefined);

  // a rest day in the run continues it
  const sevenRest = [10, 9, 8, 6, 5, 4, 3].map((b) => rec(b, 'dhuhr', 20));
  assert.equal(earnedMilestones(sevenRest, new Set([day(7)])).days7, day(4));
  // a gap resets
  const gap = [10, 9, 8, 6, 5, 4].map((b) => rec(b, 'dhuhr', 20));
  assert.equal(earnedMilestones(gap, new Set()).days7, undefined);

  const f3 = [5, 4, 3].map((b) => rec(b, 'fajr', 2));
  assert.equal(earnedMilestones(f3, new Set()).fajr3, day(3));
  assert.equal(earnedMilestones([5, 4].map((b) => rec(b, 'fajr', 2)), new Set()).fajr3, undefined);
  assert.equal(earnedMilestones([5, 3, 2].map((b) => rec(b, 'fajr', 2)), new Set()).fajr3, undefined);
  assert.equal(earnedMilestones([5, 3, 2].map((b) => rec(b, 'fajr', 2)), new Set([day(4)])).fajr3, day(2));
});

test('mergeEarned never moves or removes a stored date', () => {
  const r1 = mergeEarned({}, { first: '2026-12-01' });
  assert.deepEqual(r1, { merged: { first: '2026-12-01' }, changed: true });
  const r2 = mergeEarned({ first: '2026-11-01' }, { first: '2026-12-01', days7: '2026-12-05' });
  assert.deepEqual(r2.merged, { first: '2026-11-01', days7: '2026-12-05' });
  assert.equal(r2.changed, true);
  // records deleted later: stored survives
  const r3 = mergeEarned({ first: '2026-11-01' }, {});
  assert.deepEqual(r3, { merged: { first: '2026-11-01' }, changed: false });
});

test('nextDuePrayer: open prayer first, then upcoming, none on rest or when prayed', () => {
  const none = new Set();
  assert.equal(nextDuePrayer({ restToday: false, prayedToday: none, active: 'dhuhr', upcoming: 'asr' }), 'dhuhr');
  assert.equal(nextDuePrayer({ restToday: false, prayedToday: new Set(['dhuhr']), active: 'dhuhr', upcoming: 'asr' }), 'asr');
  assert.equal(nextDuePrayer({ restToday: false, prayedToday: new Set(['dhuhr', 'asr']), active: 'dhuhr', upcoming: 'asr' }), null);
  assert.equal(nextDuePrayer({ restToday: true, prayedToday: none, active: 'dhuhr', upcoming: 'asr' }), null);
  assert.equal(nextDuePrayer({ restToday: false, prayedToday: none, active: null, upcoming: null }), null);
});
