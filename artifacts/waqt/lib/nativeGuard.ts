import { NativeModules, Platform } from 'react-native';
import type { PrayerRecord, Settings } from '@/context/AppContext';
import { filterPendingNativeWindows } from '@/lib/state';

export interface WaqtGuardPermissions {
  notifications: boolean;
  overlay: boolean;
  accessibility: boolean;
  batteryIgnored: boolean;
  debugForceUntil: number;
  lastSyncedAt: number;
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
  consumePendingCheckin(): Promise<{ pending: boolean; reclaimedMin: number }>;
  saveJsonToDevice(fileName: string, content: string): Promise<{ saved: boolean; uri: string | null }>;
  setDebugForce(minutes: number): Promise<{ until: number }>;
  requestNotificationPermission(): Promise<{ granted: boolean }>;
  scheduleTestAdhan(delaySeconds: number, prayerLabel: string): Promise<{ scheduled: boolean; delaySeconds: number }>;
  openAppInfo(): Promise<void>;
  openOverlaySettings(): Promise<void>;
  openAccessibilitySettings(): Promise<void>;
  openBatterySettings(): Promise<void>;
  setReminderEnabled(prayerKey: string, enabled: boolean): Promise<void>;
  getReminderState(): Promise<ReminderState>;
  openExactAlarmSettings(): Promise<void>;
  /** Small bottom pill over Android Settings (needs the overlay permission). Text comes from the app only. */
  showSettingsHint(text: string, seconds: number, theme: string): Promise<void>;
  dismissSettingsHint(): Promise<void>;
}

export interface ReminderState {
  enabled: Record<'fajr' | 'dhuhr' | 'asr' | 'maghrib' | 'isha', boolean>;
  exactAlarm: boolean;
}

const nativeModule = NativeModules.WaqtGuard as WaqtGuardNative | undefined;

export function hasNativeAndroidGuard(): boolean {
  return Platform.OS === 'android' && Boolean(nativeModule);
}

export const WaqtGuard: WaqtGuardNative = nativeModule ?? {
  async syncState() {},
  async getPermissions() {
    return {
      notifications: false,
      overlay: false,
      accessibility: false,
      batteryIgnored: false,
      debugForceUntil: 0,
      lastSyncedAt: 0,
    };
  },
  async consumePendingCheckin() {
    return { pending: false, reclaimedMin: 0 };
  },
  async saveJsonToDevice(_fileName: string, _content: string) {
    return { saved: false, uri: null };
  },
  async setDebugForce(_minutes: number) {
    return { until: 0 };
  },
  async requestNotificationPermission() {
    return { granted: false };
  },
  async scheduleTestAdhan(_delaySeconds: number, _prayerLabel: string) {
    return { scheduled: false, delaySeconds: 0 };
  },
  async openAppInfo() {},
  async openOverlaySettings() {},
  async openAccessibilitySettings() {},
  async openBatterySettings() {},
  async setReminderEnabled() {},
  async getReminderState() {
    return { enabled: { fajr: true, dhuhr: true, asr: true, maghrib: true, isha: true }, exactAlarm: false };
  },
  async openExactAlarmSettings() {},
  async showSettingsHint() {},
  async dismissSettingsHint() {},
};

type NativeWindowInput = { dayKey: string; prayer: string; start: number; end: number };

export function syncNativeGuard(
  settings: Settings,
  windows?: NativeWindowInput[] | null,
  records: Pick<PrayerRecord, 'id'>[] = [],
): void {
  if (!hasNativeAndroidGuard()) return;
  const scheduleJson = windows && windows.length
    ? JSON.stringify(filterPendingNativeWindows(windows, records))
    : '';
  WaqtGuard.syncState(
    settings.restMode,
    settings.blockedApps,
    scheduleJson,
    settings.theme,
    settings.lang,
  ).catch(() => {});
}
