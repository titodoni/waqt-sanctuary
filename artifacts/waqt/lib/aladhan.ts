// Pure Aladhan timings parser. No React Native / AsyncStorage imports so it can be unit tested in Node.
export type TimeKey = 'fajr' | 'dhuhr' | 'asr' | 'maghrib' | 'isha' | 'sunrise';

export const ALADHAN_NAMES: Record<TimeKey, string> = {
  fajr: 'Fajr', sunrise: 'Sunrise', dhuhr: 'Dhuhr', asr: 'Asr', maghrib: 'Maghrib', isha: 'Isha',
};

export interface ParsedTimings {
  times: Partial<Record<TimeKey, number>>;
  display: Partial<Record<TimeKey, string>>;
  missing: TimeKey[];
}

/**
 * Parse `data.timings` (iso8601=true) from an Aladhan response. A single unreadable time
 * (e.g. Isha at high latitude) is reported in `missing` and left out; it is never invented.
 */
export function parseAladhanTimings(data: unknown): ParsedTimings {
  const timings = (data as { timings?: Record<string, unknown> } | null | undefined)?.timings;
  const times: Partial<Record<TimeKey, number>> = {};
  const display: Partial<Record<TimeKey, string>> = {};
  const missing: TimeKey[] = [];
  (Object.keys(ALADHAN_NAMES) as TimeKey[]).forEach((k) => {
    const iso = timings && typeof timings === 'object' ? timings[ALADHAN_NAMES[k]] : undefined;
    const t = typeof iso === 'string' && iso ? Date.parse(iso) : NaN;
    if (typeof iso !== 'string' || Number.isNaN(t) || iso.length < 16) {
      missing.push(k);
      return;
    }
    times[k] = t;
    display[k] = iso.substring(11, 16);
  });
  return { times, display, missing };
}
