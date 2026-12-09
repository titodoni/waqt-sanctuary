import React, { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { useApp } from '@/context/AppContext';
import { useColors } from '@/hooks/useColors';
import { hasNativeAndroidGuard, WaqtGuard, type WaqtGuardPermissions } from '@/lib/nativeGuard';
import { formatCountdown } from '@/lib/prayer';
import { haptic } from '@/lib/haptics';
import { Btn, F, Sheet, SwitchRow, T } from '@/components/ui';

export function DevToolsSheet({
  visible,
  onClose,
  perms,
  onRefreshPerms,
}: {
  visible: boolean;
  onClose: () => void;
  perms: WaqtGuardPermissions;
  onRefreshPerms: () => void;
}) {
  const c = useColors();
  const { t, devTools, updateDevTools, updateSettings } = useApp();
  const nativeGuard = hasNativeAndroidGuard();
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!visible) return;
    onRefreshPerms();
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [visible, onRefreshPerms]);

  const forceActive = perms.debugForceUntil > now;
  const forceRemaining = forceActive ? formatCountdown(perms.debugForceUntil - now) : null;

  const scheduleTest = (seconds: number) => {
    WaqtGuard.scheduleTestAdhan(seconds, t('prayerTimeLabel'))
      .then(() => {
        haptic.success();
        onRefreshPerms();
      })
      .catch(() => {
        void WaqtGuard.openOverlaySettings();
      });
  };

  return (
    <Sheet visible={visible} onClose={onClose} testID="devtools-sheet" scroll>
      <T variant="title">Developer tools</T>
      <T variant="small">Hidden tools for real-device recording and verification. Never shown to regular users.</T>

      {nativeGuard ? (
        <View style={[styles.box, { borderColor: c.border, backgroundColor: c.card }]}>
          <T variant="small" color={c.foreground} style={{ fontFamily: F.medium }}>Native Android guard</T>
          <View style={styles.row}>
            <Btn
              testID="dev-test-10s"
              label="Test pause (10s)"
              onPress={() => scheduleTest(10)}
              style={{ flex: 1 }}
            />
            <Btn
              testID="dev-test-30s"
              kind="outline"
              label="Test (30s)"
              onPress={() => scheduleTest(30)}
              style={{ flex: 1 }}
            />
          </View>
          <SwitchRow
            testID="dev-force-window"
            title="Force prayer window (30 min)"
            note={forceRemaining ? `Active · auto-expires in ${forceRemaining}` : 'Temporarily blocks selected apps for 30 minutes'}
            value={forceActive}
            onChange={(next) => {
              WaqtGuard.setDebugForce(next ? 30 : 0)
                .then(() => onRefreshPerms())
                .catch(() => {});
            }}
          />
        </View>
      ) : null}

      <View style={[styles.box, { borderColor: c.border, backgroundColor: c.card }]}>
        <SwitchRow
          testID="dev-friday-override"
          title="Friday (Jumu'ah) override"
          note="Temporarily display Friday Jumu'ah copy on any weekday"
          value={devTools.fridayOverride}
          onChange={(v) => updateDevTools({ fridayOverride: v })}
        />
        <Btn
          testID="dev-rerun-onboarding"
          kind="outline"
          label="Re-run onboarding"
          onPress={() => {
            haptic.tap();
            updateSettings({ onboarded: false });
            onClose();
            router.replace('/onboarding');
          }}
        />
      </View>

      <View style={[styles.box, { borderColor: c.border, backgroundColor: c.card }]}>
        <T variant="small" color={c.foreground} style={{ fontFamily: F.medium }}>Status</T>
        <T variant="small">Version: 1.0.0</T>
        {nativeGuard ? (
          <>
            <T variant="small">
              Permissions: notif={perms.notifications ? 'ok' : 'off'} · overlay={perms.overlay ? 'ok' : 'off'} · a11y={perms.accessibility ? 'ok' : 'off'} · battery={perms.batteryIgnored ? 'ok' : 'off'}
            </T>
            <T variant="small">
              Last schedule sync: {perms.lastSyncedAt > 0 ? new Date(perms.lastSyncedAt).toLocaleTimeString() : 'none'}
            </T>
          </>
        ) : (
          <T variant="small">Native guard: unavailable on this platform</T>
        )}
      </View>

      <Btn
        testID="dev-hide"
        kind="ghost"
        label="Hide developer tools"
        onPress={() => {
          updateDevTools({ enabled: false, fridayOverride: false });
          onClose();
        }}
      />
      <Btn kind="ghost" label="Close" onPress={onClose} testID="dev-close" />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  box: {
    gap: 10,
    padding: 12,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
  },
  row: {
    flexDirection: 'row',
    gap: 8,
  },
});
