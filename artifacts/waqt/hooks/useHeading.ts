import { useEffect, useState } from 'react';
import { Platform } from 'react-native';
import { Magnetometer } from 'expo-sensors';

export type HeadingSource = 'checking' | 'sensor' | 'manual';

/** Magnetometer heading (magnetic north) with a manual fallback. */
export function useHeading(enabled: boolean) {
  const [source, setSource] = useState<HeadingSource>('checking');
  const [sensorHeading, setSensorHeading] = useState(0);
  const [manual, setManual] = useState(0);

  useEffect(() => {
    if (!enabled) return;
    let sub: { remove: () => void } | null = null;
    let cancelled = false;
    (async () => {
      try {
        if (Platform.OS === 'web') throw new Error('web');
        const ok = await Magnetometer.isAvailableAsync();
        if (!ok || cancelled) { if (!cancelled) setSource('manual'); return; }
        Magnetometer.setUpdateInterval(120);
        let smooth: number | null = null;
        sub = Magnetometer.addListener(({ x, y }) => {
          let angle = (Math.atan2(y, x) * 180) / Math.PI;
          angle = angle >= 0 ? angle : angle + 360;
          // device top relative to magnetic north
          const h = (angle - 90 + 360) % 360;
          if (smooth === null) smooth = h;
          else {
            let d = h - smooth;
            if (d > 180) d -= 360;
            if (d < -180) d += 360;
            smooth = (smooth + d * 0.25 + 360) % 360;
          }
          setSensorHeading(smooth);
        });
        setSource('sensor');
      } catch {
        if (!cancelled) setSource('manual');
      }
    })();
    return () => { cancelled = true; sub?.remove(); };
  }, [enabled]);

  return {
    source,
    heading: source === 'sensor' ? sensorHeading : manual,
    setManual,
    useManual: () => setSource('manual'),
  };
}
