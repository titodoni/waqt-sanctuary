import type { FocusLog, PrayerRecord, RestInterval } from '@/context/AppContext';

/** Pure state helpers: deterministic, side-effect free, easy to unit test. */

/** Keep the first record per id; never drops distinct history. */
export function dedupeRecords(records: PrayerRecord[]): PrayerRecord[] {
  const seen = new Set<string>();
  return records.filter((r) => (seen.has(r.id) ? false : (seen.add(r.id), true)));
}

/** Keep one log per focus session (legacy entries without a session id are kept). */
export function dedupeFocusLog(log: FocusLog[]): FocusLog[] {
  const seen = new Set<number>();
  return log.filter((f) => (f.session == null ? true : seen.has(f.session) ? false : (seen.add(f.session), true)));
}

/** Records written before the timing engine (no engineVersion) become engineVersion 1: shown as "prayed", points kept. */
export function migrateRecords(records: PrayerRecord[]): PrayerRecord[] {
  return records.map((r) => (r.engineVersion ? r : { ...r, engineVersion: 1 as const }));
}

export type RecordKind = 'first' | 'onTime' | 'late' | 'logged' | 'prayed';

/** How a record is shown. Legacy (engine 1) records are only ever 'prayed'. */
export function recordKind(r: PrayerRecord): RecordKind {
  if (r.engineVersion !== 2 || !r.timing) return 'prayed';
  return r.timing;
}

/** True only for engine-2 records answered within 30 minutes ("at the call"). */
export function isAtTheCall(r: PrayerRecord): boolean {
  const k = recordKind(r);
  return k === 'first' || k === 'onTime';
}

export type Timing = 'first' | 'onTime' | 'late' | 'logged';
export interface TimingResult { delayMin: number; timing: Exclude<Timing, 'logged'>; timingFactor: number }

const MIN = 60000;
const CALL_MIN = 30;

/**
 * Whole minutes left in the 30-minute "at the call" span (shortened for windows under 30 min).
 * Null when the span has not started or is over. Minute resolution on purpose: no pressure.
 */
export function callMinutesLeft(adhan: number, windowEnd: number, now: number): number | null {
  if (!Number.isFinite(adhan) || !Number.isFinite(windowEnd) || now < adhan) return null;
  const capMs = Math.min(CALL_MIN * 60000, windowEnd - adhan);
  const left = adhan + capMs - now;
  return left > 0 ? Math.ceil(left / 60000) : null;
}
const FIRST_MIN = 5;

/**
 * Timing of the prayer start relative to the adhan. Factor = 1 - 0.03*d for 0 <= d <= 30 min
 * (10% at 30), 0 after. Windows shorter than 30 min scale the 30 over the window length.
 * Masjid + jama'ah and Jumu'ah keep factor 1 while the start is inside the window.
 */
export function classifyTiming(a: {
  adhan: number; windowEnd: number; startedAt: number;
  congregation: 'solo' | 'jamaah' | null; place: 'home' | 'masjid' | null; jumuah?: boolean;
}): TimingResult {
  const d = Math.max(0, (a.startedAt - a.adhan) / MIN);
  const len = (a.windowEnd - a.adhan) / MIN;
  const cap = len > 0 ? Math.min(CALL_MIN, len) : CALL_MIN;
  const inside = a.startedAt < a.windowEnd;
  const exempt = inside && (Boolean(a.jumuah) || (a.place === 'masjid' && a.congregation === 'jamaah'));
  const firstCap = FIRST_MIN * (cap / CALL_MIN);
  if (exempt) return { delayMin: d, timing: d <= firstCap ? 'first' : 'onTime', timingFactor: 1 };
  if (!inside || d > cap) return { delayMin: d, timing: 'late', timingFactor: 0 };
  const factor = Math.round((1 - 0.03 * (d * (CALL_MIN / cap))) * 1e6) / 1e6;
  return { delayMin: d, timing: d <= firstCap ? 'first' : 'onTime', timingFactor: factor };
}

export interface PrayerScore {
  points: number;
  base: number; // 10 x timingFactor
  jamaahMultiplier: number; // 1 or 2.7 (waqt.'s own weighting)
  placeBonus: number; // 0 or 15, only when timingFactor > 0
}

/**
 * Optional score detail. points = 10 x timingFactor x (jamaah ? 2.7 : 1) + placeBonus.
 * Place bonus (+15) is the place suited to the user (brother: masjid, sister: home) and
 * only applies when the prayer earned timing credit (factor > 0). Rounded to 1 decimal.
 */
export function scorePrayer(a: {
  timingFactor: number;
  congregation: 'solo' | 'jamaah' | null;
  place: 'home' | 'masjid' | null;
  gender: 'brother' | 'sister' | string;
}): PrayerScore {
  const f = Math.max(0, Math.min(1, a.timingFactor));
  const jamaahMultiplier = a.congregation === 'jamaah' ? 2.7 : 1;
  const suited = (a.gender === 'brother' && a.place === 'masjid') || (a.gender === 'sister' && a.place === 'home');
  const placeBonus = f > 0 && suited ? 15 : 0;
  const base = 10 * f;
  const points = f > 0 ? Math.round((base * jamaahMultiplier + placeBonus) * 10) / 10 : 0;
  return { points, base, jamaahMultiplier, placeBonus };
}

/** Shift a YYYY-MM-DD key by whole days, independent of device timezone. */
export function shiftDayKey(key: string, days: number): string {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

/**
 * Streak by record dayKey: a day counts when at least one prayer is logged (any timing).
 * Rest days are protected (skipped). Today without a record never breaks the streak.
 */
export function computeStreak(a: {
  todayKey: string; firstKey: string; loggedKeys: Set<string>; restKeys: Set<string>;
}): number {
  let streak = 0;
  for (let i = 0; i < 400; i++) {
    const k = shiftDayKey(a.todayKey, -i);
    if (k < a.firstKey) break;
    // A day with a logged prayer counts even on a rest day.
    if (a.loggedKeys.has(k)) { streak += 1; continue; }
    if (a.restKeys.has(k)) continue;
    if (i === 0) continue;
    break;
  }
  return streak;
}

/** Collapse repeated open rest intervals into the earliest one. Closed intervals are untouched. */
export function normalizeRest(rest: RestInterval[]): RestInterval[] {
  let openSeen = false;
  return rest.filter((r) => {
    if (r.end !== null) return true;
    if (openSeen) return false;
    openSeen = true;
    return true;
  });
}

/** Enable/disable rest without stacking duplicate open intervals. */
export function toggleRest(rest: RestInterval[], on: boolean, now: number): RestInterval[] {
  const next = [...rest];
  const open = next.findIndex((r) => r.end === null);
  if (on) { if (open < 0) next.push({ start: now, end: null }); }
  else if (open >= 0) next[open] = { ...next[open], end: now };
  return next;
}

/**
 * Insert, or honestly update the existing record for the same prayer.
 * Original completion time and on-time status are preserved; points are replaced, never added.
 */
export function upsertRecord(records: PrayerRecord[], r: PrayerRecord, now: number): { records: PrayerRecord[]; result: 'added' | 'updated' } {
  const i = records.findIndex((x) => x.id === r.id);
  if (i < 0) return { records: [...records, r], result: 'added' };
  const old = records[i];
  const next = [...records];
  // Timing fields (delayMin, timing, timingFactor, engineVersion) come from `old` and are never recomputed.
  next[i] = {
    ...old,
    congregation: r.congregation,
    place: r.place,
    jumuah: r.jumuah ?? old.jumuah,
    points: old.onTime ? r.points : 0,
    updatedAt: now,
  };
  return { records: next, result: 'updated' };
}

/** True if any rest interval overlaps [d0, d1). */
export function overlapsRest(rest: RestInterval[], d0: number, d1: number, now: number) {
  return rest.some((r) => r.start < d1 && (r.end ?? now) > d0);
}

/** Merge persisted settings onto defaults, stripping retired demo keys. */
export function mergePersistedSettings<T extends Record<string, unknown>>(
  defaults: T,
  raw: Record<string, unknown> | undefined,
): T {
  const merged = { ...defaults, ...(raw ?? {}) } as Record<string, unknown>;
  delete merged.statsMode;
  delete merged.fridayPreview;
  return merged as T;
}

export interface NativeScheduleWindow {
  key: string;
  start: number;
  end: number;
}

interface DayLike {
  dateKey: string;
  times: Record<'fajr' | 'sunrise' | 'dhuhr' | 'asr' | 'maghrib' | 'isha', number>;
}

/**
 * Flatten consecutive days into prayer windows (Fajr->sunrise, Dhuhr->Asr, Asr->Maghrib,
 * Maghrib->Isha, Isha->next Fajr). The native guard enforces from this list while the app is
 * closed, so it must span several days. Days are expected sorted ascending.
 */
export function buildMultiDayWindows(days: DayLike[]): Array<{ dayKey: string; prayer: string; start: number; end: number }> {
  const out: Array<{ dayKey: string; prayer: string; start: number; end: number }> = [];
  days.forEach((d, i) => {
    const next = days[i + 1];
    const ends = {
      fajr: d.times.sunrise,
      dhuhr: d.times.asr,
      asr: d.times.maghrib,
      maghrib: d.times.isha,
      isha: next ? next.times.fajr : d.times.fajr + 86400000,
    };
    (['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'] as const).forEach((prayer) => {
      if (!Number.isFinite(d.times[prayer]) || !Number.isFinite(ends[prayer])) return;
      out.push({ dayKey: d.dateKey, prayer, start: d.times[prayer], end: ends[prayer] });
    });
  });
  return out;
}

/**
 * Filter prayer windows down to ONLY unprayed windows for the native Android guard.
 * Once a prayer is logged in `records` (`${dayKey}:${prayer}`), it must no longer block apps.
 */
export function filterPendingNativeWindows(
  windows: Array<{ dayKey: string; prayer: string; start: number; end: number }>,
  records: Array<{ id: string }>,
): NativeScheduleWindow[] {
  const prayed = new Set(records.map((r) => r.id));
  return windows
    .filter((w) => !prayed.has(`${w.dayKey}:${w.prayer}`))
    .map((w) => ({ key: w.prayer, start: w.start, end: w.end }));
}

/**
 * Pure mirror of WaqtPrefs.getActivePrayerLabel window matching.
 * Returns null if windows are empty, never synced, or no window contains `now`.
 */
export function selectActiveWindow(
  windows: NativeScheduleWindow[],
  syncedAt: number | null,
  now: number,
): NativeScheduleWindow | null {
  if (!windows.length) return null;
  // Windows are absolute timestamps, so an old sync is harmless: it simply has no window for `now`.
  if (syncedAt == null) return null;
  for (const w of windows) {
    if (now >= w.start && now < w.end) return w;
  }
  return null;
}
