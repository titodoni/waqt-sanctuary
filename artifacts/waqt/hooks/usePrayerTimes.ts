import { useEffect, useMemo, useState } from 'react';
import { AppState } from 'react-native';
import { useQueries } from '@tanstack/react-query';
import { useApp } from '@/context/AppContext';
import { buildSchedule, civilKey, DAY_MS, fetchDay, PrayerWindow } from '@/lib/prayer';

export function useNow(intervalMs = 1000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), intervalMs);
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') setNow(Date.now()); });
    return () => { clearInterval(id); sub.remove(); };
  }, [intervalMs]);
  return now;
}

export function usePrayerTimes() {
  const { settings } = useApp();
  const { lat, lng } = settings.location;
  const method = settings.method;
  const now = useNow(1000);
  const [anchor, setAnchor] = useState(() => Date.now());

  const qs = useQueries({
    queries: [-1, 0, 1].map((o) => {
      const ts = anchor + o * DAY_MS;
      return {
        queryKey: ['times', lat.toFixed(3), lng.toFixed(3), method, civilKey(ts)],
        queryFn: () => fetchDay(lat, lng, method, ts),
        staleTime: 6 * 3600000,
        retry: 1,
      };
    }),
  });
  const [y, t, m] = [qs[0].data, qs[1].data, qs[2].data];

  // Date refresh: civil midnight or crossing tomorrow's Fajr re-anchors.
  useEffect(() => {
    if (civilKey(now) !== civilKey(anchor) || (m && now >= m.times.fajr)) setAnchor(now);
  }, [now, anchor, m]);

  const schedule = useMemo(() => (t ? buildSchedule(y, t, m, now) : null), [y, t, m, now]);

  return {
    now,
    schedule,
    today: t,
    loading: qs[1].isLoading,
    error: qs[1].error as Error | null,
    fetching: qs.some((q) => q.isFetching),
    isCached: qs.some((q) => q.data?.source === 'cache'),
    refetch: () => qs.forEach((q) => q.refetch()),
  };
}

export function isFridayFor(w: PrayerWindow | null, override = false) {
  return override || w?.weekday === 'Friday';
}
