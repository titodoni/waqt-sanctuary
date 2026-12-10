/**
 * Pure logic for the Stats v2 screen ("Your lamps"). No React Native / AsyncStorage / alias imports,
 * so node tests can import this file directly. Every figure is derived from real records; below
 * the stated thresholds a function returns null and the UI shows nothing instead of a guess.
 * Wording rule: a late, retro-logged or legacy prayer is simply "prayed" (sage lamp). Never "late".
 */

export type StatPrayer = 'fajr' | 'dhuhr' | 'asr' | 'maghrib' | 'isha';
export const STAT_PRAYERS: StatPrayer[] = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];

/** Structural subset of PrayerRecord. */
export interface TimingRecord {
  id?: string;
  dayKey: string;
  prayer: StatPrayer;
  congregation: 'solo' | 'jamaah' | null;
  place: 'home' | 'masjid' | null;
  delayMin?: number | null;
  timing?: 'first' | 'onTime' | 'late' | 'logged';
  engineVersion?: 1 | 2;
}

/** Lit kinds: first = at the call (<=5 min), near = soon after (<=30 min), later = prayed. */
export type LampKind = 'first' | 'near' | 'later';
export type CellState = LampKind | 'empty' | 'rest';

export const WEEK_DAYS = 7;
export const MIN_STEADY = 3;
export const MIN_LATE_REMINDER = 3;
export const FAJR_RUN_MIN = 3;
export const DAY_RUN_MIN = 2;
export const WEEK_MILESTONE_DAYS = 7;

/** Shift a YYYY-MM-DD key by whole days, independent of device timezone. */
export function shiftKey(key: string, days: number): string {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

/** One record per id (or day:prayer). The first one wins, matching dedupeRecords. */
export function dedupe<T extends TimingRecord>(records: T[]): T[] {
  const seen = new Set<string>();
  return records.filter((r) => {
    const id = r.id ?? `${r.dayKey}:${r.prayer}`;
    if (seen.has(id)) return false;
    seen.add(id);
    return true;
  });
}

/** Lamp kind of a record. Only engine-2 first/onTime are "at the call"; everything else is prayed. */
export function lampKind(r: TimingRecord): LampKind {
  if (r.engineVersion === 2 && r.timing === 'first') return 'first';
  if (r.engineVersion === 2 && r.timing === 'onTime') return 'near';
  return 'later';
}

/** Whole minutes after the adhan when the record has a real measured delay; null for logged/legacy. */
export function recordMinutes(r: TimingRecord): number | null {
  if (r.engineVersion !== 2 || r.timing === 'logged' || r.timing == null) return null;
  if (typeof r.delayMin !== 'number' || !Number.isFinite(r.delayMin)) return null;
  return Math.max(0, Math.round(r.delayMin));
}

export interface WeekCell {
  prayer: StatPrayer;
  state: CellState;
  /** Minutes after the adhan for a timed lamp, else null. */
  minutes: number | null;
  /** True for an engine-2 'logged' record (added afterwards). */
  retro: boolean;
}
export interface WeekDay {
  dayKey: string;
  isToday: boolean;
  rest: boolean;
  cells: WeekCell[];
}

/** Seven days, oldest first, today last. A rest day with no record shows rest lamps. */
export function buildWeek(records: TimingRecord[], restKeys: ReadonlySet<string>, todayKey: string): WeekDay[] {
  const recs = dedupe(records);
  const byKey = new Map<string, TimingRecord>();
  recs.forEach((r) => byKey.set(`${r.dayKey}:${r.prayer}`, r));
  const days: WeekDay[] = [];
  for (let i = WEEK_DAYS - 1; i >= 0; i--) {
    const dayKey = shiftKey(todayKey, -i);
    const rest = restKeys.has(dayKey);
    const cells = STAT_PRAYERS.map((prayer): WeekCell => {
      const r = byKey.get(`${dayKey}:${prayer}`);
      if (r) return { prayer, state: lampKind(r), minutes: recordMinutes(r), retro: r.engineVersion === 2 && r.timing === 'logged' };
      return { prayer, state: rest ? 'rest' : 'empty', minutes: null, retro: false };
    });
    days.push({ dayKey, isToday: i === 0, rest, cells });
  }
  return days;
}

export interface WeekFacts {
  /** Prayed records this week (rest lamps excluded). */
  total: number;
  /** first + near. */
  close: number;
  legacyOnly: boolean;
  /** Closest measured start to the adhan; ties go to the most recent day. */
  closest: { minutes: number; dayKey: string; prayer: StatPrayer } | null;
  jamaah: number;
  masjid: number;
  home: number;
  /** Any record with a stored congregation or place choice. */
  hasTogether: boolean;
  steady: { prayer: StatPrayer; n: number } | null;
  /** Prayer with the most 'late' (engine 2) records, at least MIN_LATE_REMINDER. */
  later: { prayer: StatPrayer; n: number } | null;
}

export function weekFacts(week: WeekDay[], records: TimingRecord[]): WeekFacts {
  const keys = new Set(week.map((d) => d.dayKey));
  const recs = dedupe(records).filter((r) => keys.has(r.dayKey));
  const close = recs.filter((r) => lampKind(r) !== 'later').length;
  const legacyOnly = recs.length > 0 && recs.every((r) => r.engineVersion !== 2);
  let closest: WeekFacts['closest'] = null;
  for (const r of recs) {
    const m = recordMinutes(r);
    if (m == null) continue;
    if (!closest || m < closest.minutes || (m === closest.minutes && r.dayKey > closest.dayKey)) {
      closest = { minutes: m, dayKey: r.dayKey, prayer: r.prayer };
    }
  }
  const withC = recs.filter((r) => r.congregation || r.place);
  let steady: WeekFacts['steady'] = null;
  let later: WeekFacts['later'] = null;
  for (const p of STAT_PRAYERS) {
    const mine = recs.filter((r) => r.prayer === p);
    const nFirst = mine.filter((r) => lampKind(r) === 'first').length;
    if (nFirst >= MIN_STEADY && (!steady || nFirst > steady.n)) steady = { prayer: p, n: nFirst };
    const nLate = mine.filter((r) => r.engineVersion === 2 && r.timing === 'late').length;
    if (nLate >= MIN_LATE_REMINDER && (!later || nLate > later.n)) later = { prayer: p, n: nLate };
  }
  return {
    total: recs.length,
    close,
    legacyOnly,
    closest,
    jamaah: recs.filter((r) => r.congregation === 'jamaah').length,
    masjid: recs.filter((r) => r.place === 'masjid').length,
    home: recs.filter((r) => r.place === 'home').length,
    hasTogether: withC.length > 0,
    steady,
    later,
  };
}

/**
 * Consecutive days ending today (or yesterday while today is still unfolding) for which `has(day)`
 * is true. Rest days are skipped when `restSkips` (they do not break and do not add).
 */
function runEndingToday(
  todayKey: string,
  restKeys: ReadonlySet<string>,
  has: (key: string) => boolean,
  restCounts: boolean,
): number {
  let run = 0;
  for (let i = 0; i < 400; i++) {
    const k = shiftKey(todayKey, -i);
    if (has(k)) { run += 1; continue; }
    if (restKeys.has(k)) { if (restCounts) run += 1; continue; }
    if (i === 0) continue; // today still unfolding never breaks the run
    break;
  }
  return run;
}

/** Fajr began at the call, consecutive days ending today. Rest days are skipped, not counted. */
export function fajrAtCallRun(records: TimingRecord[], restKeys: ReadonlySet<string>, todayKey: string): number {
  const days = new Set(dedupe(records).filter((r) => r.prayer === 'fajr' && lampKind(r) === 'first').map((r) => r.dayKey));
  return runEndingToday(todayKey, restKeys, (k) => days.has(k), false);
}

/** Days in a row with a prayer or a rest day, ending today. Rest counts as lit. */
export function dayRun(records: TimingRecord[], restKeys: ReadonlySet<string>, todayKey: string): number {
  const days = new Set(dedupe(records).map((r) => r.dayKey));
  return runEndingToday(todayKey, restKeys, (k) => days.has(k), true);
}

export type HeroKey = 'new' | 'rest' | 'legacy' | 'full';
export type CheerKey = 'fajr' | 'days' | 'legacy' | 'new' | 'rest';
export interface Hero {
  key: HeroKey;
  /** Count for the sentence: close/total for full, total for legacy. */
  close?: number;
  total?: number;
  cheer: { key: CheerKey; n?: number } | null;
}

/**
 * Headline picker, first match wins:
 * rest today with nothing prayed today -> rest; nothing this week -> new (honest empty state);
 * only pre-timing records -> legacy; otherwise the full sentence with an optional streak line.
 */
export function pickHero(a: {
  facts: WeekFacts; restToday: boolean; prayedToday: number; fajrRun: number; dayRun: number;
}): Hero {
  const f = a.facts;
  if (a.restToday && a.prayedToday === 0) return { key: 'rest', cheer: { key: 'rest' } };
  if (f.total === 0) return { key: 'new', cheer: { key: 'new' } };
  if (f.legacyOnly) {
    return { key: 'legacy', total: f.total, cheer: { key: 'legacy' } };
  }
  const cheer: Hero['cheer'] = a.fajrRun >= FAJR_RUN_MIN
    ? { key: 'fajr', n: a.fajrRun }
    : a.dayRun >= DAY_RUN_MIN ? { key: 'days', n: a.dayRun } : null;
  return { key: 'full', close: f.close, total: f.total, cheer };
}

export type NextStep =
  | { id: 'legacy' }
  | { id: 'remNew' }
  | { id: 'rem'; prayer: StatPrayer };

/**
 * One optional card, never a nag. `remindersOff` is true/false when known (native Android build)
 * and null when unknown: then no reminder suggestion is made at all. Hidden on rest days.
 */
export function pickNextStep(a: {
  facts: WeekFacts; restToday: boolean; remindersOff: boolean | null; isNew: boolean;
}): NextStep | null {
  if (a.restToday) return null;
  if (a.facts.legacyOnly) return { id: 'legacy' };
  if (a.remindersOff !== true) return null;
  if (a.isNew) return { id: 'remNew' };
  if (a.facts.later) return { id: 'rem', prayer: a.facts.later.prayer };
  return null;
}

/** True when every reminder is off. Null when the state is unknown. */
export function remindersAllOff(enabled: Record<StatPrayer, boolean> | null | undefined): boolean | null {
  if (!enabled) return null;
  return !STAT_PRAYERS.some((p) => enabled[p]);
}

export type MilestoneId = 'first' | 'days7' | 'fajr3';
export const MILESTONE_IDS: MilestoneId[] = ['first', 'days7', 'fajr3'];

/**
 * Earned milestones over ALL history, each with the day it was first earned (derived from the
 * records themselves). Rest days continue a day run but never start one.
 */
export function earnedMilestones(records: TimingRecord[], restKeys: ReadonlySet<string>): Partial<Record<MilestoneId, string>> {
  const recs = dedupe(records);
  const out: Partial<Record<MilestoneId, string>> = {};
  const firsts = recs.filter((r) => lampKind(r) === 'first').map((r) => r.dayKey).sort();
  if (firsts.length) out.first = firsts[0];

  const prayedDays = new Set(recs.map((r) => r.dayKey));
  const sorted = [...prayedDays].sort();
  if (sorted.length) {
    let run = 0;
    let key = sorted[0];
    const last = sorted[sorted.length - 1];
    for (let guard = 0; guard < 4000 && key <= last; guard++, key = shiftKey(key, 1)) {
      if (prayedDays.has(key) || (run > 0 && restKeys.has(key))) {
        run += 1;
        if (run >= WEEK_MILESTONE_DAYS && !out.days7) { out.days7 = key; break; }
      } else run = 0;
    }
  }

  const fajrDays = new Set(recs.filter((r) => r.prayer === 'fajr' && lampKind(r) === 'first').map((r) => r.dayKey));
  const fs = [...fajrDays].sort();
  if (fs.length) {
    let run = 0;
    let key = fs[0];
    const last = fs[fs.length - 1];
    for (let guard = 0; guard < 4000 && key <= last; guard++, key = shiftKey(key, 1)) {
      if (fajrDays.has(key)) {
        run += 1;
        if (run >= FAJR_RUN_MIN) { out.fajr3 = key; break; }
      } else if (!restKeys.has(key)) run = 0;
    }
  }
  return out;
}

/** Merge computed milestones into the device-local store. A stored date is never moved or removed. */
export function mergeEarned(
  stored: Partial<Record<MilestoneId, string>>,
  computed: Partial<Record<MilestoneId, string>>,
): { merged: Partial<Record<MilestoneId, string>>; changed: boolean } {
  const merged: Partial<Record<MilestoneId, string>> = { ...stored };
  let changed = false;
  MILESTONE_IDS.forEach((id) => {
    if (!merged[id] && computed[id]) { merged[id] = computed[id]; changed = true; }
  });
  return { merged, changed };
}

/**
 * The lamp that is "waiting" today: the open prayer if it is not yet prayed, else the next
 * upcoming one if not prayed. Null on rest days or when nothing is open or upcoming.
 */
export function nextDuePrayer(a: {
  restToday: boolean; prayedToday: ReadonlySet<StatPrayer>; active: StatPrayer | null; upcoming: StatPrayer | null;
}): StatPrayer | null {
  if (a.restToday) return null;
  if (a.active && !a.prayedToday.has(a.active)) return a.active;
  if (a.upcoming && !a.prayedToday.has(a.upcoming)) return a.upcoming;
  return null;
}
