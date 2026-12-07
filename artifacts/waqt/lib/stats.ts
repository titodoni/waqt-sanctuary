import { civilKey, DAY_MS, PRAYERS, PrayerKey } from '@/lib/prayer';
import type { FocusLog, PrayerRecord, RestInterval } from '@/context/AppContext';
import { dedupeFocusLog, dedupeRecords, overlapsRest } from '@/lib/state';

export type CellPrayer = 'onTime' | 'late' | null;
export interface DayCell { key: string; date: number; onTime: number; excused: boolean; inactive: boolean; isToday: boolean; prayers: Record<PrayerKey, CellPrayer> }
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

function startOfDay(ts: number) {
  const d = new Date(ts);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

export function computeStats(input: StatsInput, now: number): StatsResult {
  const today0 = startOfDay(now);
  const firstDay0 = startOfDay(input.firstUseAt);
  const byDay = new Map<string, PrayerRecord[]>();
  const records = dedupeRecords(input.records);
  const focusLog = dedupeFocusLog(input.focusLog);
  records.forEach((r) => {
    const list = byDay.get(r.dayKey) ?? [];
    list.push(r);
    byDay.set(r.dayKey, list);
  });
  const excusedDay = (d0: number) => {
    return overlapsRest(input.rest, d0, d0 + DAY_MS, now);
  };

  const grid: DayCell[] = [];
  let eligible = 0;
  let onTimeCount = 0;
  const pEl: Record<PrayerKey, number> = { fajr: 0, dhuhr: 0, asr: 0, maghrib: 0, isha: 0 };
  const pOn: Record<PrayerKey, number> = { fajr: 0, dhuhr: 0, asr: 0, maghrib: 0, isha: 0 };

  for (let i = 29; i >= 0; i--) {
    const d0 = today0 - i * DAY_MS + 3600000 * 2; // DST-safe nudge
    const day0 = startOfDay(d0);
    const key = civilKey(day0);
    const recs = byDay.get(key) ?? [];
    const isToday = i === 0;
    const inactive = day0 < firstDay0;
    const excused = !inactive && excusedDay(day0);
    // Excused days are shown only as rest: their records stay in history but are never represented as prayed.
    const shown = excused ? [] : recs;
    const onTime = shown.filter((r) => r.onTime).length;
    const prayers = {} as Record<PrayerKey, CellPrayer>;
    PRAYERS.forEach((p) => { const r = shown.find((x) => x.prayer === p); prayers[p] = r ? (r.onTime ? 'onTime' : 'late') : null; });
    grid.push({ key, date: day0, onTime, excused, inactive, isToday, prayers });
    if (inactive || excused) continue;
    onTimeCount += onTime;
    PRAYERS.forEach((p) => {
      const r = recs.find((x) => x.prayer === p);
      if (isToday && !r) return; // today still unfolding, never penalise
      pEl[p] += 1;
      eligible += 1;
      if (r?.onTime) pOn[p] += 1;
    });
  }

  let streak = 0;
  for (let i = 0; i < 400; i++) {
    const day0 = startOfDay(today0 - i * DAY_MS + 7200000);
    if (day0 < firstDay0) break;
    if (excusedDay(day0)) continue; // protected
    const n = (byDay.get(civilKey(day0)) ?? []).filter((r) => r.onTime).length;
    if (n > 0) streak += 1;
    else if (i === 0) continue;
    else break;
  }

  const perPrayer = {} as Record<PrayerKey, number>;
  PRAYERS.forEach((p) => { perPrayer[p] = pEl[p] ? pOn[p] / pEl[p] : 0; });

  return {
    onTimePct: eligible ? onTimeCount / eligible : 0,
    eligible,
    onTimeCount,
    perPrayer,
    reclaimedMin: Math.round(focusLog.reduce((a, f) => a + f.minutes, 0)),
    indexTotal: Math.round(records.reduce((a, r) => {
      const d0 = startOfDay(new Date(`${r.dayKey}T12:00:00`).getTime());
      return excusedDay(d0) ? a : a + r.points;
    }, 0) * 10) / 10,
    streak,
    grid,
    hasAny: records.length > 0 || focusLog.length > 0,
  };
}

/** Deterministic, clearly-labelled sample. Never written to real storage. */
export function sampleInput(now: number): StatsInput {
  let seed = 527;
  const rnd = () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let x = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
  const today0 = startOfDay(now);
  const weights: Record<PrayerKey, number> = { fajr: 0.46, dhuhr: 0.81, asr: 0.72, maghrib: 0.88, isha: 0.67 };
  const records: PrayerRecord[] = [];
  const focusLog: FocusLog[] = [];
  for (let i = 29; i >= 1; i--) {
    const day0 = startOfDay(today0 - i * DAY_MS + 7200000);
    const key = civilKey(day0);
    PRAYERS.forEach((p, idx) => {
      if (rnd() < weights[p] + (30 - i) * 0.006) {
        const jam = rnd() < 0.3;
        records.push({
          id: `${key}:${p}`, dayKey: key, prayer: p, completedAt: day0 + (5 + idx * 3.5) * 3600000,
          onTime: true, congregation: jam ? 'jamaah' : 'solo', place: jam ? 'masjid' : 'home', points: jam ? 27 : 10,
        });
        focusLog.push({ at: day0, minutes: [5, 10, 15, 10, 20][Math.floor(rnd() * 5)] });
      }
    });
  }
  const restStart = startOfDay(today0 - 12 * DAY_MS + 7200000);
  return {
    records,
    focusLog,
    rest: [{ start: restStart, end: restStart + 3 * DAY_MS - 1 }],
    firstUseAt: today0 - 40 * DAY_MS,
  };
}
