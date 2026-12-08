import { NativeModules, Platform } from 'react-native';
import type { Settings } from '@/context/AppContext';
import { PRAYERS, type DayTimes } from '@/lib/prayer';

export interface WaqtGuardPermissions {
  overlay: boolean;
  accessibility: boolean;
  batteryIgnored: boolean;
  demoForceWindow: boolean;
}

interface WaqtGuardNative {
  syncState(
    restMode: boolean,
    blockedApps: string[],
    scheduleJson: string,
    theme: string,
    lang: string,
  ): Promise<void>;
  getPermissions(): Promise<WaqtGuardPermissions>;
  setDemoForceWindow(enabled: boolean): Promise<{ enabled: boolean }>;
  scheduleTestAdhan(delaySeconds: number, prayerLabel: string): Promise<{ scheduled: boolean; delaySeconds: number }>;
  openAppInfo(): Promise<void>;
  openOverlaySettings(): Promise<void>;
  openAccessibilitySettings(): Promise<void>;
  openBatterySettings(): Promise<void>;
}

const nativeModule = NativeModules.WaqtGuard as WaqtGuardNative | undefined;

export function hasNativeAndroidGuard(): boolean {
  return Platform.OS === 'android' && Boolean(nativeModule);
}

export const WaqtGuard: WaqtGuardNative = nativeModule ?? {
  async syncState() {},
  async getPermissions() {
    return { overlay: false, accessibility: false, batteryIgnored: false, demoForceWindow: false };
  },
  async setDemoForceWindow(enabled: boolean) {
    return { enabled };
  },
  async scheduleTestAdhan(_delaySeconds: number, _prayerLabel: string) {
    return { scheduled: false, delaySeconds: 0 };
  },
  async openAppInfo() {},
  async openOverlaySettings() {},
  async openAccessibilitySettings() {},
  async openBatterySettings() {},
};

export function syncNativeGuard(settings: Settings, today?: DayTimes): void {
  if (!hasNativeAndroidGuard()) return;
  const scheduleJson = today
    ? JSON.stringify(PRAYERS.map((key) => ({ key, time: today.display[key] })))
    : '';
  WaqtGuard.syncState(
    settings.restMode,
    settings.blockedApps,
    scheduleJson,
    settings.theme,
    settings.lang,
  ).catch(() => {});
}
