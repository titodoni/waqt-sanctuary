import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { JAKARTA, PrayerKey } from '@/lib/prayer';
import { Lang, makeT, makeTp, TFn, TpFn } from '@/lib/i18n';
import { dedupeRecords, migrateRecords, mergePersistedSettings, normalizeRest, toggleRest, upsertRecord } from '@/lib/state';

export type Gender = 'brother' | 'sister' | 'skip';
export type Theme = 'dark' | 'light';
export type SnoozeReason = 'driving' | 'meeting' | 'scrolling';

export interface LocationSetting { lat: number; lng: number; label: string; source: 'reference' | 'gps' | 'city'; updatedAt: number | null }

export interface Settings {
  lang: Lang;
  name: string;
  gender: Gender;
  theme: Theme;
  method: number;
  location: LocationSetting;
  restMode: boolean;
  blockedApps: string[];
  onboarded: boolean;
  firstUseAt: number;
}

export interface DevToolsState {
  enabled: boolean;
  fridayOverride: boolean;
}

export interface PrayerRecord {
  id: string; // dayKey:prayer  (one per prayer per day)
  dayKey: string;
  prayer: PrayerKey;
  completedAt: number;
  onTime: boolean;
  congregation: 'solo' | 'jamaah' | null;
  place: 'home' | 'masjid' | null;
  points: number;
  jumuah?: boolean;
  startedAt?: number;
  updatedAt?: number;
  /** Engine v2 fields. Absent on legacy records (engineVersion 1 after migration). */
  delayMin?: number | null;
  timing?: 'first' | 'onTime' | 'late' | 'logged';
  timingFactor?: number;
  engineVersion?: 1 | 2;
}

export interface Snooze { id: string; dayKey: string; prayer: PrayerKey; reason: SnoozeReason; at: number; until: number }

export interface FocusSession {
  prayer: PrayerKey | null;
  dayKey: string | null;
  windowStart: number | null;
  windowEnd: number | null;
  jumuah: boolean;
  startedAt: number;
  endsAt: number;
  durationMin: number;
}

export interface FocusLog { at: number; minutes: number; session?: number }
export interface Note { id: string; text: string; at: number; prayer: PrayerKey | null }
export interface RestInterval { start: number; end: number | null }

interface Persisted {
  settings: Settings;
  records: PrayerRecord[];
  snoozes: Snooze[];
  focus: FocusSession | null;
  focusLog: FocusLog[];
  notes: Note[];
  rest: RestInterval[];
}

const KEY = 'waqt:state:v1';
const DEV_KEY = 'waqt:devtools:v1';

export const REFERENCE_LOCATION: LocationSetting = {
  lat: JAKARTA.lat, lng: JAKARTA.lng, label: 'Jakarta', source: 'reference', updatedAt: null,
};

function defaults(): Persisted {
  return {
    settings: {
      lang: 'en', name: '', gender: 'skip', theme: 'dark', method: 20, location: REFERENCE_LOCATION,
      restMode: false, blockedApps: ['Instagram', 'TikTok'],
      onboarded: false, firstUseAt: Date.now(),
    },
    records: [], snoozes: [], focus: null, focusLog: [], notes: [], rest: [],
  };
}

interface Ctx extends Persisted {
  t: TFn;
  tp: TpFn;
  isRTL: boolean;
  devTools: DevToolsState;
  updateDevTools: (p: Partial<DevToolsState>) => void;
  updateSettings: (p: Partial<Settings>) => void;
  setRestMode: (on: boolean) => void;
  addRecord: (r: PrayerRecord) => boolean;
  saveRecord: (r: PrayerRecord) => 'added' | 'updated';
  getRecord: (id: string) => PrayerRecord | undefined;
  exportJSON: () => string;
  hasRecord: (id: string) => boolean;
  addSnooze: (s: Snooze) => void;
  clearSnooze: (id: string) => void;
  startFocus: (f: FocusSession) => void;
  endFocus: () => void;
  logFocus: (minutes: number, session?: number) => void;
  addNote: (text: string, prayer: PrayerKey | null) => void;
  deleteNote: (id: string) => void;
  clearAll: () => void;
}

export const AppContext = createContext<Ctx | null>(null);

const uid = () => `${Date.now().toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`;

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<Persisted>(defaults);
  const [devTools, setDevTools] = useState<DevToolsState>({ enabled: false, fridayOverride: false });
  const [loaded, setLoaded] = useState(false);
  const ref = useRef(state);
  ref.current = state;

  useEffect(() => {
    Promise.all([
      AsyncStorage.getItem(KEY).catch(() => null),
      AsyncStorage.getItem(DEV_KEY).catch(() => null),
    ])
      .then(([raw, devRaw]) => {
        if (raw) {
          try {
            const p = JSON.parse(raw) as Partial<Persisted>;
            const d = defaults();
            const records = migrateRecords(dedupeRecords(p.records ?? []));
            const rest = normalizeRest(p.rest ?? []);
            const settings = mergePersistedSettings(
              d.settings as unknown as Record<string, unknown>,
              p.settings as unknown as Record<string, unknown> | undefined,
            ) as unknown as Settings;
            setState({ ...d, ...p, records, rest, settings });
          } catch {}
        }
        if (devRaw) {
          try {
            const dp = JSON.parse(devRaw) as Partial<DevToolsState>;
            setDevTools({ enabled: Boolean(dp.enabled), fridayOverride: Boolean(dp.fridayOverride) });
          } catch {}
        }
      })
      .finally(() => setLoaded(true));
  }, []);

  useEffect(() => {
    if (loaded) AsyncStorage.setItem(KEY, JSON.stringify(state)).catch(() => {});
  }, [state, loaded]);

  const updateDevTools = useCallback((p: Partial<DevToolsState>) => {
    setDevTools((cur) => {
      const next = { ...cur, ...p };
      AsyncStorage.setItem(DEV_KEY, JSON.stringify(next)).catch(() => {});
      return next;
    });
  }, []);

  const updateSettings = useCallback((p: Partial<Settings>) => {
    setState((s) => ({ ...s, settings: { ...s.settings, ...p } }));
  }, []);

  const setRestMode = useCallback((on: boolean) => {
    setState((s) => {
      const rest = toggleRest(s.rest, on, Date.now());
      return { ...s, rest, settings: { ...s.settings, restMode: on } };
    });
  }, []);

  const hasRecord = useCallback((id: string) => ref.current.records.some((r) => r.id === id), []);

  const addRecord = useCallback((r: PrayerRecord) => {
    if (ref.current.records.some((x) => x.id === r.id)) return false;
    setState((s) => (s.records.some((x) => x.id === r.id) ? s : { ...s, records: [...s.records, r] }));
    return true;
  }, []);

  const getRecord = useCallback((id: string) => ref.current.records.find((r) => r.id === id), []);

  /** Insert, or honestly update the existing record for this prayer. Timing stays original. */
  const saveRecord = useCallback((r: PrayerRecord): 'added' | 'updated' => {
    const exists = ref.current.records.some((x) => x.id === r.id);
    setState((s) => ({ ...s, records: upsertRecord(s.records, r, Date.now()).records }));
    return exists ? 'updated' : 'added';
  }, []);

  const value = useMemo<Ctx>(() => {
    const lang = state.settings.lang;
    return {
      ...state,
      t: makeT(lang),
      tp: makeTp(lang),
      isRTL: lang === 'ar',
      devTools,
      updateDevTools,
      updateSettings,
      setRestMode,
      addRecord,
      hasRecord,
      saveRecord,
      getRecord,
      exportJSON: () => JSON.stringify({ app: 'waqt.', format: 1, exportedAt: new Date().toISOString(), note: 'Personal data exported from this device. Contains no passwords or secrets.', ...state }, null, 2),
      addSnooze: (sn) => setState((s) => ({ ...s, snoozes: [...s.snoozes.filter((x) => x.until > Date.now()), sn] })),
      clearSnooze: (id) => setState((s) => ({ ...s, snoozes: s.snoozes.filter((x) => x.id !== id) })),
      startFocus: (f) => setState((s) => ({ ...s, focus: f })),
      endFocus: () => setState((s) => ({ ...s, focus: null })),
      logFocus: (minutes, session) => setState((s) => (session != null && s.focusLog.some((f) => f.session === session) ? s : { ...s, focusLog: [...s.focusLog, { at: Date.now(), minutes: Math.round(minutes * 10) / 10, session }] })),
      addNote: (text, prayer) => setState((s) => ({ ...s, notes: [{ id: uid(), text, at: Date.now(), prayer }, ...s.notes] })),
      deleteNote: (id) => setState((s) => ({ ...s, notes: s.notes.filter((n) => n.id !== id) })),
      clearAll: () => setState({
        ...defaults(),
        settings: { ...defaults().settings, lang, theme: state.settings.theme, onboarded: state.settings.onboarded },
      }),
    };
  }, [state, devTools, updateDevTools, updateSettings, setRestMode, addRecord, hasRecord, saveRecord, getRecord]);

  if (!loaded) return null;
  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const c = useContext(AppContext);
  if (!c) throw new Error('useApp must be inside AppProvider');
  return c;
}

export { uid };
