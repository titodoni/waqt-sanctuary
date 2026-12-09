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
 * Returns null if windows are empty, schedule is stale (>24h), or no window contains `now`.
 */
export function selectActiveWindow(
  windows: NativeScheduleWindow[],
  syncedAt: number | null,
  now: number,
): NativeScheduleWindow | null {
  if (!windows.length) return null;
  if (syncedAt == null || now - syncedAt > 24 * 3600000) return null;
  for (const w of windows) {
    if (now >= w.start && now < w.end) return w;
  }
  return null;
}
