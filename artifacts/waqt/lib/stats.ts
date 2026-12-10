import { civilKey, DAY_MS, PRAYERS, PrayerKey } from '@/lib/prayer';
import type { FocusLog, PrayerRecord, RestInterval } from '@/context/AppContext';
import { computeStreak, dedupeFocusLog, dedupeRecords, isAtTheCall, overlapsRest, recordKind, shiftDayKey } from '@/lib/state';

export type CellPrayer = 'onTime' | 'late' | 'prayed' | null;
export interface DayCell { key: string; date: number; onTime: number; logged: number; excused: boolean; inactive: boolean; isToday: boolean; prayers: Record<PrayerKey, CellPrayer> }
export interface StatsResult {
  onTimePct: number;
  eligible: number;
  onTimeCount: number;
  perPrayer: Record<PrayerKey, number>;
  reclaimedMin: number;
  indexTotal: number;
  streak: number;
  grid: DayCell[];
  hasAny: boolean;
}

export interface StatsInput { records: PrayerRecord[]; rest: RestInterval[]; firstUseAt: number; focusLog: FocusLog[] }

/** Local midnight of a YYYY-MM-DD civil key (used only to compare against rest timestamps). */
function keyStart(key: string) {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d).getTime();
}

/**
 * `todayKey` is the civil day to treat as today (defaults to the device's). Days are grouped by
 * each record's own dayKey and walked with key arithmetic, never by device-local midnight.
 */
export function computeStats(input: StatsInput & { todayKey?: string }, now: number): StatsResult {
  const todayKey = input.todayKey ?? civilKey(now);
  const byDay = new Map<string, PrayerRecord[]>();
  const records = dedupeRecords(input.records);
  const focusLog = dedupeFocusLog(input.focusLog);
  records.forEach((r) => {
    const list = byDay.get(r.dayKey) ?? [];
    list.push(r);
    byDay.set(r.dayKey, list);
  });
  const firstKey = records.reduce((m, r) => (r.dayKey < m ? r.dayKey : m), civilKey(input.firstUseAt));
  const excusedKey = (key: string) => {
    const d0 = keyStart(key);
    return overlapsRest(input.rest, d0, d0 + DAY_MS, now);
  };

  const grid: DayCell[] = [];
  let eligible = 0;
  let onTimeCount = 0;
  const pEl: Record<PrayerKey, number> = { fajr: 0, dhuhr: 0, asr: 0, maghrib: 0, isha: 0 };
  const pOn: Record<PrayerKey, number> = { fajr: 0, dhuhr: 0, asr: 0, maghrib: 0, isha: 0 };

  for (let i = 29; i >= 0; i--) {
    const key = shiftDayKey(todayKey, -i);
    const recs = byDay.get(key) ?? [];
    const isToday = i === 0;
    const inactive = key < firstKey;
    const excused = !inactive && excusedKey(key);
    // Records made on a rest day still count and are shown; only the percentage skips the day.
    const onTime = recs.filter(isAtTheCall).length;
    const prayers = {} as Record<PrayerKey, CellPrayer>;
    PRAYERS.forEach((p) => {
      const r = recs.find((x) => x.prayer === p);
      const k = r ? recordKind(r) : null;
      prayers[p] = !r ? null : k === 'first' || k === 'onTime' ? 'onTime' : k === 'late' ? 'late' : 'prayed';
    });
    grid.push({ key, date: keyStart(key), onTime, logged: recs.length, excused, inactive, isToday, prayers });
    if (inactive || excused) continue;
    PRAYERS.forEach((p) => {
      const r = recs.find((x) => x.prayer === p);
      if (!r && isToday) return; // today still unfolding, never penalise
      if (r && recordKind(r) === 'prayed') return; // legacy: not part of "at the call"
      pEl[p] += 1;
      eligible += 1;
      if (r && isAtTheCall(r)) { pOn[p] += 1; onTimeCount += 1; }
    });
  }

  const loggedKeys = new Set(records.map((r) => r.dayKey));
  const restKeys = new Set<string>();
  for (let i = 0; i < 400; i++) { const k = shiftDayKey(todayKey, -i); if (excusedKey(k)) restKeys.add(k); }
  const streak = computeStreak({ todayKey, firstKey, loggedKeys, restKeys });

  const perPrayer = {} as Record<PrayerKey, number>;
  PRAYERS.forEach((p) => { perPrayer[p] = pEl[p] ? pOn[p] / pEl[p] : 0; });

  return {
    onTimePct: eligible ? onTimeCount / eligible : 0,
    eligible,
    onTimeCount,
    perPrayer,
    reclaimedMin: Math.round(focusLog.reduce((a, f) => a + f.minutes, 0)),
    indexTotal: Math.round(records.reduce((a, r) => (excusedKey(r.dayKey) ? a : a + r.points), 0) * 10) / 10,
    streak,
    grid,
    hasAny: records.length > 0 || focusLog.length > 0,
  };
}
