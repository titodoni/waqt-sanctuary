import AsyncStorage from '@react-native-async-storage/async-storage';
import { haversine } from './overpass';
import { parseAladhanTimings, type TimeKey } from './aladhan';

export type PrayerKey = 'fajr' | 'dhuhr' | 'asr' | 'maghrib' | 'isha';
export const PRAYERS: PrayerKey[] = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];
export const DAY_MS = 86400000;

export const JAKARTA = { lat: -6.2088, lng: 106.8456 };

export const METHODS: { id: number; name: string }[] = [
  { id: 20, name: 'Kementerian Agama RI (Indonesia)' },
  { id: 17, name: 'JAKIM (Malaysia)' },
  { id: 11, name: 'MUIS (Singapore)' },
  { id: 3, name: 'Muslim World League' },
  { id: 2, name: 'ISNA (North America)' },
  { id: 4, name: 'Umm al-Qura (Makkah)' },
  { id: 5, name: 'Egyptian General Authority' },
  { id: 1, name: 'University of Islamic Sciences, Karachi' },
  { id: 8, name: 'Gulf Region' },
  { id: 9, name: 'Kuwait' },
  { id: 10, name: 'Qatar' },
  { id: 16, name: 'Dubai' },
  { id: 13, name: 'Diyanet (Türkiye)' },
  { id: 12, name: 'UOIF (France)' },
  { id: 15, name: 'Moonsighting Committee' },
  { id: 21, name: 'Morocco' },
  { id: 23, name: 'Jordan' },
];

export const METHOD_SHORT: Record<number, string> = {
  20: 'KEMENAG', 17: 'JAKIM', 11: 'MUIS', 3: 'MWL', 2: 'ISNA', 4: 'Umm al-Qura', 5: 'Egypt GAS', 1: 'Karachi',
  8: 'Gulf', 9: 'Kuwait', 10: 'Qatar', 16: 'Dubai', 13: 'Diyanet', 12: 'UOIF', 15: 'MCW', 21: 'Morocco', 23: 'Jordan',
};

export type { TimeKey };

export interface DayTimes {
  dateKey: string; // YYYY-MM-DD in the location's timezone
  weekday: string; // English weekday from Aladhan
  hijri: string;
  hijriAr?: string;
  gregorian: string;
  timezone: string;
  /** When `incomplete` is true, keys listed as unreadable by Aladhan are absent at runtime. */
  times: Record<TimeKey, number>;
  display: Record<TimeKey, string>;
  incomplete?: boolean;
  source: 'network' | 'cache';
  fetchedAt: number;
}

const pad = (n: number) => String(n).padStart(2, '0');
export function civilKey(ts: number) {
  const d = new Date(ts);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function cacheKey(lat: number, lng: number, method: number, ts: number) {
  return `waqt:times:${lat.toFixed(3)},${lng.toFixed(3)}:${method}:${civilKey(ts)}`;
}

export async function fetchDay(lat: number, lng: number, method: number, ts: number): Promise<DayTimes> {
  const key = cacheKey(lat, lng, method, ts);
  try {
    const url = `https://api.aladhan.com/v1/timings/${Math.floor(ts / 1000)}?latitude=${lat}&longitude=${lng}&method=${method}&iso8601=true`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`Aladhan HTTP ${res.status}`);
    const json = await res.json();
    if (json.code !== 200 || !json.data) throw new Error('Aladhan returned no timings');
    const d = json.data;
    const parsed = parseAladhanTimings(d);
    const incomplete = parsed.missing.length > 0;
    if (incomplete) {
      const rawCached = await AsyncStorage.getItem(key).catch(() => null);
      if (rawCached) return { ...(JSON.parse(rawCached) as DayTimes), source: 'cache' };
    }
    const times = parsed.times as Record<TimeKey, number>;
    const display = parsed.display as Record<TimeKey, string>;
    const [dd, mm, yyyy] = String(d.date.gregorian.date).split('-');
    const out: DayTimes = {
      dateKey: `${yyyy}-${mm}-${dd}`,
      weekday: d.date.gregorian.weekday?.en ?? '',
      hijri: `${d.date.hijri.day} ${d.date.hijri.month.en} ${d.date.hijri.year}`,
      hijriAr: d.date.hijri.month?.ar ? `${d.date.hijri.day} ${d.date.hijri.month.ar} ${d.date.hijri.year}` : undefined,
      gregorian: d.date.readable ?? '',
      timezone: d.meta?.timezone ?? '',
      times,
      display,
      ...(incomplete ? { incomplete: true } : {}),
      source: 'network',
      fetchedAt: Date.now(),
    };
    if (!incomplete) AsyncStorage.setItem(key, JSON.stringify(out)).catch(() => {});
    return out;
  } catch (e) {
    const raw = await AsyncStorage.getItem(key).catch(() => null);
    if (raw) {
      const cached = JSON.parse(raw) as DayTimes;
      return { ...cached, source: 'cache' };
    }
    throw e;
  }
}

export interface PrayerWindow {
  prayer: PrayerKey;
  dayKey: string;
  weekday: string;
  start: number;
  end: number;
  display: string;
}

export interface Schedule {
  day: DayTimes;
  windows: PrayerWindow[];
  active: PrayerWindow | null;
  upcoming: PrayerWindow | null;
}

export function buildSchedule(
  y: DayTimes | undefined,
  t: DayTimes,
  m: DayTimes | undefined,
  now: number,
): Schedule {
  let day = t;
  let next = m;
  if (now < t.times.fajr && y) {
    day = y;
    next = t;
  }
  const ends: Record<PrayerKey, number> = {
    fajr: day.times.sunrise,
    dhuhr: day.times.asr,
    asr: day.times.maghrib,
    maghrib: day.times.isha,
    isha: next ? next.times.fajr : day.times.fajr + DAY_MS,
  };
  const ok = (n: number | undefined): n is number => typeof n === 'number' && Number.isFinite(n);
  const windows: PrayerWindow[] = [];
  PRAYERS.forEach((p) => {
    const start = day.times[p];
    const end = ends[p];
    if (!ok(start) || !ok(end)) return; // unknown time: skip the window, never invent one
    windows.push({ prayer: p, dayKey: day.dateKey, weekday: day.weekday, start, end, display: day.display[p] });
  });
  const active = windows.find((w) => now >= w.start && now < w.end) ?? null;
  let upcoming = windows.find((w) => w.start > now) ?? null;
  if (!upcoming && next && ok(next.times.fajr) && ok(next.times.sunrise)) {
    upcoming = {
      prayer: 'fajr', dayKey: next.dateKey, weekday: next.weekday,
      start: next.times.fajr, end: next.times.sunrise, display: next.display.fajr,
    };
  }
  return { day, windows, active, upcoming };
}

export function formatCountdown(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return h > 0 ? `${h}:${pad(m)}:${pad(sec)}` : `${pad(m)}:${pad(sec)}`;
}

export function clockTime(ts: number) {
  const d = new Date(ts);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/* ---------- Qibla ---------- */
export const KAABA = { lat: 21.4225, lng: 39.8262 };
export function qiblaBearing(lat: number, lng: number) {
  const r = Math.PI / 180;
  const φ1 = lat * r;
  const φ2 = KAABA.lat * r;
  const Δλ = (KAABA.lng - lng) * r;
  const y = Math.sin(Δλ);
  const x = Math.cos(φ1) * Math.tan(φ2) - Math.sin(φ1) * Math.cos(Δλ);
  return (Math.atan2(y, x) / r + 360) % 360;
}

/* ---------- Overpass ---------- */
export {
  type Mosque,
  OVERPASS_ENDPOINTS,
  OVERPASS_USER_AGENT,
  haversine,
  buildOverpassQuery,
  parseOverpassMosques,
  fetchMosques,
} from './overpass';

export function kmToMakkah(lat: number, lng: number) {
  return Math.round(haversine({ lat, lng }, KAABA) / 1000);
}

export function localDate(ts: number, lang: string) {
  const loc = lang === 'ar' ? 'ar' : lang === 'id' ? 'id-ID' : lang === 'ms' ? 'ms-MY' : 'en-GB';
  try { return new Date(ts).toLocaleDateString(loc, { day: 'numeric', month: 'long', year: 'numeric' }); } catch { return civilKey(ts); }
}
