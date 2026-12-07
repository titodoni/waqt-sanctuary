import { useState } from 'react';
import { Linking, Platform } from 'react-native';
import * as Location from 'expo-location';
import { REFERENCE_LOCATION, useApp } from '@/context/AppContext';
import { haptic } from '@/lib/haptics';

export type SyncStatus = 'idle' | 'syncing' | 'denied' | 'error' | 'done';

export function useLocationSync() {
  const { updateSettings } = useApp();
  const [status, setStatus] = useState<SyncStatus>('idle');
  const [canAskAgain, setCanAskAgain] = useState(true);

  const sync = async () => {
    setStatus('syncing');
    try {
      const perm = await Location.requestForegroundPermissionsAsync();
      setCanAskAgain(perm.canAskAgain);
      if (perm.status !== 'granted') {
        setStatus('denied');
        haptic.warn();
        return;
      }
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      let label = '';
      if (Platform.OS !== 'web') {
        try {
          const [g] = await Location.reverseGeocodeAsync({ latitude: pos.coords.latitude, longitude: pos.coords.longitude });
          label = g?.city ?? g?.subregion ?? g?.region ?? '';
        } catch {}
      }
      updateSettings({
        location: {
          lat: pos.coords.latitude, lng: pos.coords.longitude,
          label: label || `${pos.coords.latitude.toFixed(2)}, ${pos.coords.longitude.toFixed(2)}`,
          source: 'gps', updatedAt: Date.now(),
        },
      });
      setStatus('done');
      haptic.success();
    } catch {
      setStatus('error');
    }
  };

  const useReference = () => { updateSettings({ location: REFERENCE_LOCATION }); setStatus('idle'); };
  const openSettings = () => { if (Platform.OS !== 'web') Linking.openSettings().catch(() => {}); };
  const dismiss = () => setStatus('idle');

  return { status, canAskAgain, sync, useReference, openSettings, dismiss };
}
