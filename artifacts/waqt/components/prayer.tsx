import React, { useEffect, useRef, useState } from 'react';
import { Animated, Linking, Platform, Pressable, StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, Line, LinearGradient, Path, Stop } from 'react-native-svg';
import { MaterialCommunityIcons, Feather } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { useColors } from '@/hooks/useColors';
import { useApp } from '@/context/AppContext';
import { fetchMosques, METHODS, PRAYERS, PrayerKey, Schedule } from '@/lib/prayer';
import { Btn, Chip, F, Sheet, Skeleton, T } from '@/components/ui';
import { haptic } from '@/lib/haptics';
import type { SyncStatus } from '@/hooks/useLocationSync';

export const PRAYER_ICON: Record<PrayerKey, keyof typeof MaterialCommunityIcons.glyphMap> = {
  fajr: 'weather-sunset-up', dhuhr: 'white-balance-sunny', asr: 'weather-partly-cloudy', maghrib: 'weather-sunset-down', isha: 'weather-night',
};

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

export function SunArc({ progress, children }: { progress: number; children?: React.ReactNode }) {
  const c = useColors();
  const p = Math.min(1, Math.max(0, progress));
  const R = 130, cx = 150, cy = 150;
  const x = cx - R * Math.cos(Math.PI * p);
  const y = cy - R * Math.sin(Math.PI * p);
  const pulse = useRef(new Animated.Value(14)).current;
  useEffect(() => {
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(pulse, { toValue: 22, duration: 1800, useNativeDriver: false }),
      Animated.timing(pulse, { toValue: 14, duration: 1800, useNativeDriver: false }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [pulse]);
  return (
    <View style={{ width: '100%', aspectRatio: 300 / 172, alignItems: 'center' }}>
      <Svg width="100%" height="100%" viewBox="0 0 300 172">
        <Defs>
          <LinearGradient id="arc" x1="0" y1="0" x2="1" y2="0">
            <Stop offset="0" stopColor={c.primary} stopOpacity="0.25" />
            <Stop offset="1" stopColor={c.primary} stopOpacity="1" />
          </LinearGradient>
        </Defs>
        <Path d={`M20 150 A130 130 0 0 1 280 150`} stroke={c.border} strokeWidth={2} strokeDasharray="2 7" strokeLinecap="round" fill="none" />
        {p > 0.001 ? <Path d={`M20 150 A130 130 0 0 1 ${x.toFixed(2)} ${y.toFixed(2)}`} stroke="url(#arc)" strokeWidth={3} strokeLinecap="round" fill="none" /> : null}
        <Line x1={6} y1={150} x2={294} y2={150} stroke={c.border} strokeWidth={1} />
        <AnimatedCircle cx={x} cy={y} r={pulse} fill={c.primary} opacity={0.14} />
        <Circle cx={x} cy={y} r={8} fill={c.primary} />
      </Svg>
      <View style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'flex-end', paddingBottom: 30 }]}>{children}</View>
    </View>
  );
}

export function PrayerStrip({ schedule, doneIds, snoozedPrayer, jumuah }: {
  schedule: Schedule; doneIds: Set<string>; snoozedPrayer: PrayerKey | null; jumuah: boolean;
}) {
  const c = useColors();
  const { t } = useApp();
  return (
    <View style={styles.strip} testID="prayer-strip">
      {schedule.windows.map((w) => {
        const active = schedule.active?.prayer === w.prayer;
        const done = doneIds.has(`${w.dayKey}:${w.prayer}`);
        const snoozed = snoozedPrayer === w.prayer;
        const name = w.prayer === 'dhuhr' && jumuah ? t('jumuah') : t(w.prayer);
        return (
          <View key={w.prayer} style={styles.stripItem} testID={`prayer-${w.prayer}`}>
            <View style={[styles.stripIcon, {
              backgroundColor: done ? c.primary : active ? c.primarySoft : 'transparent',
              borderColor: active || done ? c.primary : c.border,
            }]}>
              <MaterialCommunityIcons name={PRAYER_ICON[w.prayer]} size={19} color={done ? c.primaryForeground : active ? c.primary : c.mutedForeground} />
              {snoozed ? <View style={[styles.snoozeDot, { backgroundColor: c.calm, borderColor: c.card }]} /> : null}
            </View>
            <T variant="small" color={active ? c.foreground : c.mutedForeground} style={{ textAlign: 'center', fontFamily: active ? F.bold : F.medium, fontSize: 11.5 }} numberOfLines={1}>{name}</T>
            <T variant="small" color={c.mutedForeground} style={{ textAlign: 'center', fontVariant: ['tabular-nums'], fontSize: 11.5 }}>{w.display}</T>
          </View>
        );
      })}
    </View>
  );
}

export function MethodSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const c = useColors();
  const { t, settings, updateSettings } = useApp();
  return (
    <Sheet visible={visible} onClose={onClose} testID="method-sheet" scroll>
      <T variant="title">{t('methodTitle')}</T>
      <T variant="small">{t('methodNote')}</T>
      {METHODS.map((m) => {
        const on = m.id === settings.method;
        return (
          <Pressable key={m.id} testID={`method-${m.id}`} onPress={() => { haptic.tap(); updateSettings({ method: m.id }); onClose(); }}
            style={[styles.methodRow, { borderColor: on ? c.primary : c.border, backgroundColor: on ? c.primarySoft : 'transparent' }]}>
            <T style={{ flex: 1 }}>{m.name}</T>
            {on ? <Feather name="check" size={18} color={c.primary} /> : null}
          </Pressable>
        );
      })}
      <Btn kind="ghost" label={t('close')} onPress={onClose} testID="method-close" />
    </Sheet>
  );
}

export function LocationNotice({ status, canAskAgain, onRetry, onSettings, onReference, onDismiss }: {
  status: SyncStatus; canAskAgain: boolean; onRetry: () => void; onSettings: () => void; onReference: () => void; onDismiss: () => void;
}) {
  const c = useColors();
  const { t } = useApp();
  if (status !== 'denied' && status !== 'error') return null;
  return (
    <View testID="location-notice" style={[styles.notice, { borderColor: c.border, backgroundColor: c.card }]}>
      <View style={styles.rowGap}>
        <Feather name="map-pin" size={16} color={c.destructive} />
        <T style={{ flex: 1, fontFamily: F.bold }}>{status === 'denied' ? t('locDeniedTitle') : t('locError')}</T>
        <Pressable testID="location-notice-dismiss" onPress={onDismiss} hitSlop={10}><Feather name="x" size={18} color={c.mutedForeground} /></Pressable>
      </View>
      {status === 'denied' ? <T variant="small">{t('locDeniedBody')}</T> : null}
      <View style={[styles.rowGap, { flexWrap: 'wrap' }]}>
        {status === 'denied' && !canAskAgain && Platform.OS !== 'web'
          ? <Chip label={t('openSettings')} active onPress={onSettings} testID="location-open-settings" />
          : <Chip label={t('retry')} active onPress={onRetry} testID="location-retry" />}
        <Chip label={t('useReference')} active={false} onPress={onReference} testID="location-reference" />
      </View>
    </View>
  );
}

export function MosqueSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const c = useColors();
  const { t, settings } = useApp();
  const [radius, setRadius] = useState<500 | 1000>(1000);
  const { lat, lng, source } = settings.location;
  const q = useQuery({
    queryKey: ['mosques', lat.toFixed(4), lng.toFixed(4), radius],
    queryFn: () => fetchMosques(lat, lng, radius),
    enabled: visible,
    staleTime: 30 * 60000,
    retry: 1,
  });

  const openDirections = (mlat: number, mlng: number) => {
    haptic.soft();
    const url = Platform.OS === 'ios'
      ? `http://maps.apple.com/?daddr=${mlat},${mlng}&dirflg=w`
      : `https://www.google.com/maps/dir/?api=1&destination=${mlat},${mlng}&travelmode=walking`;
    Linking.openURL(url).catch(() => {});
  };

  return (
    <Sheet visible={visible} onClose={onClose} testID="mosque-sheet" scroll>
      <T variant="title">{t('mosqueTitle')}</T>
      {source === 'reference' ? <T variant="small" color={c.primary}>{t('mosqueRefNote')}</T> : null}
      <View style={styles.rowGap}>
        <T variant="label">{t('radius')}</T>
        <Chip label="500 m" active={radius === 500} onPress={() => setRadius(500)} testID="radius-500" />
        <Chip label="1000 m" active={radius === 1000} onPress={() => setRadius(1000)} testID="radius-1000" />
      </View>
      {q.isLoading ? (
        <View style={{ gap: 10 }}>{[0, 1, 2].map((i) => <Skeleton key={i} h={62} />)}</View>
      ) : q.isError ? (
        <View style={{ gap: 10, alignItems: 'flex-start' }}>
          <T>{t('mosqueError')}</T>
          <T variant="small">{(q.error as Error)?.message}</T>
          <Chip label={t('retry')} active onPress={() => q.refetch()} testID="mosque-retry" />
        </View>
      ) : (q.data ?? []).length === 0 ? (
        <View style={[styles.empty, { borderColor: c.border }]}>
          <MaterialCommunityIcons name="map-search-outline" size={26} color={c.mutedForeground} />
          <T variant="small" style={{ textAlign: 'center' }}>{t('mosqueEmpty', { r: radius })}</T>
          {radius === 500 ? <Chip label="1000 m" active onPress={() => setRadius(1000)} testID="mosque-widen" /> : null}
        </View>
      ) : (
        <View style={{ gap: 10 }}>
          {(q.data ?? []).slice(0, 25).map((m) => (
            <View key={m.id} style={[styles.mosqueRow, { borderColor: c.border }]} testID={`mosque-${m.id}`}>
              <View style={{ flex: 1, gap: 2 }}>
                <T numberOfLines={1} style={{ fontFamily: F.medium }}>{m.name ?? t('unnamedMosque')}</T>
                <T variant="small">{Math.round(m.distance)} m · {t('walkApprox', { m: m.walkMin })}</T>
              </View>
              <Pressable testID={`mosque-directions-${m.id}`} onPress={() => openDirections(m.lat, m.lng)} style={[styles.walkBtn, { backgroundColor: c.primarySoft }]}>
                <MaterialCommunityIcons name="walk" size={16} color={c.primary} />
                <T variant="small" color={c.primary} style={{ fontFamily: F.bold }}>{t('directions')}</T>
              </Pressable>
            </View>
          ))}
        </View>
      )}
      <T variant="small" style={{ fontSize: 11 }}>{t('etaNote')} © OpenStreetMap contributors</T>
      <Btn kind="ghost" label={t('close')} onPress={onClose} testID="mosque-close" />
    </Sheet>
  );
}

export { PRAYERS };

const styles = StyleSheet.create({
  strip: { flexDirection: 'row', justifyContent: 'space-between' },
  stripItem: { flex: 1, alignItems: 'center', gap: 5 },
  stripIcon: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', borderWidth: 1 },
  snoozeDot: { position: 'absolute', top: -1, right: -1, width: 11, height: 11, borderRadius: 6, borderWidth: 2 },
  methodRow: { flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 12 },
  notice: { borderWidth: 1, borderRadius: 18, padding: 16, gap: 10 },
  rowGap: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  empty: { borderWidth: 1, borderStyle: 'dashed', borderRadius: 18, padding: 22, alignItems: 'center', gap: 10 },
  mosqueRow: { flexDirection: 'row', alignItems: 'center', gap: 10, borderBottomWidth: StyleSheet.hairlineWidth, paddingVertical: 10 },
  walkBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999 },
});
