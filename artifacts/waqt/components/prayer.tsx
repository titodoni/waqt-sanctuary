import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Linking, Platform, Pressable, StyleSheet, View } from 'react-native';
import Svg, { Defs, Line, Path, RadialGradient, Rect, Stop } from 'react-native-svg';
import Slider from '@react-native-community/slider';
import { MaterialCommunityIcons, Feather } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { useColors } from '@/hooks/useColors';
import { useApp, PrayerRecord } from '@/context/AppContext';
import { useHeading } from '@/hooks/useHeading';
import type { PlaceKind } from '@/lib/overpass';
import { clockTime, fetchMosques, kmToMakkah, METHODS, PRAYERS, PrayerKey, PrayerWindow, qiblaBearing, Schedule } from '@/lib/prayer';
import { Btn, Chip, F, ND, Sheet, Skeleton, SwitchRow, T, Tag } from '@/components/ui';
import { haptic } from '@/lib/haptics';
import { Lamp, LampState } from '@/components/Lamp';
import { isAtTheCall, recordKind } from '@/lib/state';
import type { SyncStatus } from '@/hooks/useLocationSync';

export const PRAYER_ICON: Record<PrayerKey, keyof typeof MaterialCommunityIcons.glyphMap> = {
  fajr: 'weather-sunset-up', dhuhr: 'white-balance-sunny', asr: 'weather-partly-cloudy', maghrib: 'weather-sunset-down', isha: 'weather-night',
};

export function useSky(p: PrayerKey | null | undefined) {
  const c = useColors();
  if (!p) return c.skyIsha;
  return { fajr: c.skyFajr, dhuhr: c.skyDhuhr, asr: c.skyAsr, maghrib: c.skyMaghrib, isha: c.skyIsha }[p];
}

/** Soft ambient glow rising from the top edge, tinted by the current prayer's sky. */
export function AmbientGlow({ tint, height = 260 }: { tint: string; height?: number }) {
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { height }]}>
      <Svg width="100%" height="100%" preserveAspectRatio="none" viewBox="0 0 100 100">
        <Defs>
          <RadialGradient id="amb" cx="50" cy="0" rx="70" ry="95" gradientUnits="userSpaceOnUse">
            <Stop offset="0" stopColor={tint} stopOpacity="0.34" />
            <Stop offset="0.55" stopColor={tint} stopOpacity="0.08" />
            <Stop offset="1" stopColor={tint} stopOpacity="0" />
          </RadialGradient>
        </Defs>
        <Rect x="0" y="0" width="100" height="100" fill="url(#amb)" />
      </Svg>
    </View>
  );
}

const NIGHT_STARS: { x: number; y: number; r: number; group: 0 | 1 }[] = [
  { x: 48, y: 58, r: 1.4, group: 0 },
  { x: 76, y: 34, r: 1.8, group: 1 },
  { x: 112, y: 24, r: 1.2, group: 0 },
  { x: 148, y: 18, r: 1.5, group: 1 },
  { x: 188, y: 24, r: 1.3, group: 0 },
  { x: 224, y: 36, r: 1.7, group: 1 },
  { x: 254, y: 62, r: 1.3, group: 0 },
  { x: 64, y: 92, r: 1.1, group: 1 },
  { x: 238, y: 94, r: 1.1, group: 0 },
];

/** Sun / Moon arc: horizon line, dashed remaining path, elapsed arc, softly pulsing orb (moon + twinkling stars at night). */
export function SunArc({ progress, night = false, still = false, children }: { progress: number; night?: boolean; still?: boolean; children?: React.ReactNode }) {
  const c = useColors();
  const p = Math.min(1, Math.max(0, progress));
  const R = 130, cx = 150, cy = 150;
  const { isRTL } = useApp();
  // RTL: the sun travels right to left, mirroring the arc.
  const x = isRTL ? cx + R * Math.cos(Math.PI * p) : cx - R * Math.cos(Math.PI * p);
  const y = cy - R * Math.sin(Math.PI * p);
  const pulse = useRef(new Animated.Value(0)).current;
  const twinkleA = useRef(new Animated.Value(0)).current;
  const twinkleB = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (still) { pulse.setValue(0.5); return; }
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(pulse, { toValue: 1, duration: 2400, easing: Easing.inOut(Easing.sin), useNativeDriver: ND }),
      Animated.timing(pulse, { toValue: 0, duration: 2400, easing: Easing.inOut(Easing.sin), useNativeDriver: ND }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [pulse, still]);

  useEffect(() => {
    if (!night || still) return;
    const loopA = Animated.loop(Animated.sequence([
      Animated.timing(twinkleA, { toValue: 1, duration: 2600, easing: Easing.inOut(Easing.sin), useNativeDriver: ND }),
      Animated.timing(twinkleA, { toValue: 0, duration: 2600, easing: Easing.inOut(Easing.sin), useNativeDriver: ND }),
    ]));
    const loopB = Animated.loop(Animated.sequence([
      Animated.timing(twinkleB, { toValue: 0, duration: 3400, easing: Easing.inOut(Easing.sin), useNativeDriver: ND }),
      Animated.timing(twinkleB, { toValue: 1, duration: 3400, easing: Easing.inOut(Easing.sin), useNativeDriver: ND }),
    ]));
    loopA.start();
    loopB.start();
    return () => {
      loopA.stop();
      loopB.stop();
    };
  }, [night, still, twinkleA, twinkleB]);

  const isDark = c.scheme === 'dark';
  const arcStroke = night ? (isDark ? '#D8C79B' : '#7C6C52') : c.gold;
  const moonHalo = isDark ? '#C8D6F5' : '#8A7B64';
  const starColor = isDark ? '#E9E2CE' : '#4A5268';

  return (
    <View style={{ width: '100%', aspectRatio: 300 / 168, overflow: 'hidden', borderRadius: 16 }}>
      <Svg width="100%" height="100%" viewBox="0 0 300 168">
        {night ? (
          <>
            <Defs>
              <RadialGradient id="nightDome" cx="50%" cy="88%" rx="58%" ry="88%">
                <Stop offset="0" stopColor={isDark ? '#1A233A' : '#26304A'} stopOpacity={isDark ? '0.52' : '0.16'} />
                <Stop offset="0.7" stopColor={isDark ? '#0F1525' : '#1E2740'} stopOpacity={isDark ? '0.26' : '0.07'} />
                <Stop offset="1" stopColor={isDark ? '#0A0D16' : '#182035'} stopOpacity="0" />
              </RadialGradient>
            </Defs>
            <Path d="M20 150 A130 130 0 0 1 280 150 Z" fill="url(#nightDome)" />
          </>
        ) : null}
        <Path d="M20 150 A130 130 0 0 1 280 150" stroke={c.faint} strokeOpacity={0.55} strokeWidth={1.5} strokeDasharray="3 6" strokeLinecap="round" fill="none" />
        {p > 0.001 ? <Path d={`M${isRTL ? 280 : 20} 150 A130 130 0 0 ${isRTL ? 0 : 1} ${x.toFixed(2)} ${y.toFixed(2)}`} stroke={arcStroke} strokeWidth={3} strokeLinecap="round" fill="none" /> : null}
        <Line x1={4} y1={150} x2={296} y2={150} stroke={c.border} strokeWidth={1} />
      </Svg>

      {night ? (
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          {NIGHT_STARS.map((st, idx) => {
            const anim = st.group === 0 ? twinkleA : twinkleB;
            return (
              <Animated.View
                key={idx}
                style={{
                  position: 'absolute',
                  left: `${(st.x / 300) * 100}%`,
                  top: `${(st.y / 168) * 100}%`,
                  width: st.r * 2.2,
                  height: st.r * 2.2,
                  borderRadius: st.r * 1.1,
                  backgroundColor: starColor,
                  opacity: anim.interpolate({ inputRange: [0, 1], outputRange: [0.2, 0.85] }),
                  transform: [{ scale: anim.interpolate({ inputRange: [0, 1], outputRange: [0.75, 1.15] }) }],
                }}
              />
            );
          })}
        </View>
      ) : null}

      <View pointerEvents="none" style={[styles.orbWrap, { left: `${(x / 300) * 100}%`, top: `${(y / 168) * 100}%` }]}>
        <Animated.View
          style={[
            styles.orbHalo,
            {
              backgroundColor: night ? moonHalo : c.primary,
              opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.14, 0.3] }),
              transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.82, 1.26] }) }],
            },
          ]}
        />
        {night ? (
          <View style={[styles.moonOrb, { backgroundColor: c.card, borderColor: arcStroke }]}>
            <MaterialCommunityIcons name="moon-waning-crescent" size={13} color={arcStroke} />
          </View>
        ) : (
          <View style={[styles.orb, { backgroundColor: c.gold, borderColor: c.card }]} />
        )}
      </View>
      <View style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'flex-end', paddingBottom: 22 }]}>{children}</View>
    </View>
  );
}

/** Five lamp tiles. A lamp lights from the record: at the call, prayed, or empty. One breathing "next" lamp. */
export function PrayerTiles({ schedule, records, snoozedPrayer, jumuah, rest = false, onSelect }: {
  schedule: Schedule; records: Map<string, PrayerRecord>; snoozedPrayer: PrayerKey | null; jumuah: boolean; rest?: boolean; onSelect: (w: PrayerWindow) => void;
}) {
  const c = useColors();
  const { t } = useApp();
  return (
    <View style={styles.strip} testID="prayer-strip">
      {schedule.windows.map((w, i) => {
        const active = schedule.active?.prayer === w.prayer;
        const rec = records.get(`${w.dayKey}:${w.prayer}`);
        const snoozed = snoozedPrayer === w.prayer;
        const name = w.prayer === 'dhuhr' && jumuah ? t('jumuah') : t(w.prayer);
        const started = w.start <= Date.now();
        const state: LampState = rec
          ? (isAtTheCall(rec) ? (rec.timing === 'first' ? 'first' : 'near') : 'later')
          : rest && started ? 'rest' : 'empty';
        const next = active && !rec && !rest;
        const detail = rec
          ? (isAtTheCall(rec) ? t('firstCall') : recordKind(rec) === 'prayed' ? t('prayedShort') : rec.onTime ? t('inTime') : t('afterWindow'))
          : null;
        return (
          <Pressable key={w.prayer} testID={`prayer-${w.prayer}`} onPress={() => { haptic.tap(); onSelect(w); }}
            accessibilityRole="button" accessibilityLabel={`${name} ${w.display}${detail ? ` · ${detail}` : ''}`}
            style={({ pressed }) => [styles.tile, {
              backgroundColor: active ? c.primarySoft : pressed ? c.secondary : 'transparent',
              borderColor: active ? c.primary : c.border,
              transform: [{ scale: pressed ? 0.96 : 1 }],
            }]}>
            {snoozed ? <View style={[styles.snoozeDot, { backgroundColor: c.textSoft }]} /> : null}
            <Lamp state={state} size={34} next={next} ignite={!!rec} delay={i * 70} />
            <T variant="small" color={active ? c.primaryText : c.foreground} style={{ textAlign: 'center', fontFamily: active ? F.bold : F.medium, fontSize: 11.5 }} numberOfLines={1}>{name}</T>
            <T variant="small" color={c.textSoft} style={{ textAlign: 'center', fontVariant: ['tabular-nums'], fontSize: 11, fontFamily: F.body }}>{w.display}</T>
          </Pressable>
        );
      })}
    </View>
  );
}

export function PrayerDetailSheet({ window: w, record, now, jumuah, onClose, onEnter, onLogLate }: {
  window: PrayerWindow | null; record: PrayerRecord | undefined; now: number; jumuah: boolean;
  onClose: () => void; onEnter: () => void; onLogLate: (w: PrayerWindow) => void;
}) {
  const c = useColors();
  const { t } = useApp();
  if (!w) return <Sheet visible={false} onClose={onClose}><View /></Sheet>;
  const name = w.prayer === 'dhuhr' && jumuah ? t('jumuah') : t(w.prayer);
  const open = now >= w.start && now < w.end;
  const future = now < w.start;
  const status = record
    ? (record.onTime ? t('detailStatusDone', { t: clockTime(record.completedAt) }) : t('detailStatusLate', { t: clockTime(record.completedAt) }))
    : open ? t('detailOpen') : future ? t('detailFuture', { t: w.display }) : t('detailPast');
  return (
    <Sheet visible={!!w} onClose={onClose} testID="prayer-detail-sheet">
      <View style={styles.rowGap}>
        <View style={[styles.iconWell, { backgroundColor: open ? c.primarySoft : c.secondary }]}>
          <MaterialCommunityIcons name={PRAYER_ICON[w.prayer]} size={22} color={open ? c.primary : c.foreground} />
        </View>
        <View style={{ flex: 1 }}>
          <T variant="title">{name}</T>
          <T variant="small" style={{ fontVariant: ['tabular-nums'] }}>{t('detailWindow', { a: clockTime(w.start), b: clockTime(w.end) })}</T>
        </View>
      </View>
      <View style={[styles.statusPill, { borderColor: record ? c.sage : c.border }]}>
        {record ? <View style={[styles.dot, { backgroundColor: c.sage }]} /> : null}
        <T variant="small" color={c.foreground}>{status}</T>
      </View>
      {record ? (
        <View style={[styles.rowGap, { flexWrap: 'wrap' }]}>
          {record.congregation ? <Tag label={t(record.congregation === 'jamaah' ? 'jamaah' : 'solo')} tone="sage" /> : null}
          {record.place ? <Tag label={t(record.place)} tone="gold" /> : null}
        </View>
      ) : null}
      {open ? <Btn label={record ? t('updateCheckIn') : t('enterPrayer')} onPress={onEnter} testID="detail-enter" /> : null}
      {!record && !open && !future ? (
        <View style={{ gap: 8 }}>
          <Btn kind="outline" label={t('logLate')} onPress={() => onLogLate(w)} testID="detail-log-late" />
          <T variant="small">{t('logLateNote')}</T>
        </View>
      ) : null}
      {future ? <Btn kind="outline" label={t('notYet')} disabled onPress={() => {}} testID="detail-future" /> : null}
      <Btn kind="ghost" label={t('close')} onPress={onClose} testID="detail-close" />
    </Sheet>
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
          <Pressable key={m.id} testID={`method-${m.id}`} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={() => { haptic.tap(); updateSettings({ method: m.id }); onClose(); }}
            style={[styles.methodRow, { borderColor: on ? c.primary : c.border, backgroundColor: on ? c.primarySoft : 'transparent' }]}>
            <T style={{ flex: 1, fontFamily: F.body, writingDirection: 'ltr' }}>{m.name}</T>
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
        <Feather name="map-pin" size={16} color={c.primary} />
        <T style={{ flex: 1, fontFamily: F.bold }}>{status === 'denied' ? t('locDeniedTitle') : t('locError')}</T>
        <Pressable testID="location-notice-dismiss" onPress={onDismiss} hitSlop={10} accessibilityLabel={t('close')}><Feather name="x" size={18} color={c.mutedForeground} /></Pressable>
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

export function MosqueSheet({
  visible,
  onClose,
  onSyncLocation,
  syncingLocation,
}: {
  visible: boolean;
  onClose: () => void;
  onSyncLocation?: () => void;
  syncingLocation?: boolean;
}) {
  const c = useColors();
  const { t, tp, settings, isRTL } = useApp();
  const unit = (u: 'm' | 'km') => (isRTL ? (u === 'm' ? 'م' : 'كم') : u);
  const [radius, setRadius] = useState<500 | 1000 | 2000>(1000);
  const [kindFilter, setKindFilter] = useState<'all' | PlaceKind>('all');
  const { lat, lng, source } = settings.location;
  const q = useQuery({
    queryKey: ['mosques', lat.toFixed(4), lng.toFixed(4), radius],
    queryFn: () => fetchMosques(lat, lng, radius),
    enabled: visible,
    staleTime: 30 * 60000,
    retry: 1,
  });

  const allPlaces = q.data ?? [];
  const places = kindFilter === 'all' ? allPlaces : allPlaces.filter((m) => m.kind === kindFilter);

  const openDirections = (mlat: number, mlng: number) => {
    haptic.soft();
    const url = Platform.OS === 'ios'
      ? `http://maps.apple.com/?daddr=${mlat},${mlng}&dirflg=w`
      : `https://www.google.com/maps/dir/?api=1&destination=${mlat},${mlng}&travelmode=walking`;
    Linking.openURL(url).catch(() => {});
  };

  const openGoogleMapsSearch = () => {
    haptic.soft();
    const url = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent('mosque near me')}`;
    Linking.openURL(url).catch(() => {});
  };

  return (
    <Sheet visible={visible} onClose={onClose} testID="mosque-sheet" scroll
      footer={<Btn kind="ghost" label={t('close')} onPress={onClose} testID="mosque-close" />}>
      <T variant="title">{t('mosqueTitle')}</T>
      {source === 'reference' ? (
        <View style={[styles.notice, { borderColor: c.border, backgroundColor: c.card }]} testID="mosque-ref-prompt">
          <T variant="small" color={c.primary}>{t('mosqueRefNote')}</T>
          {onSyncLocation ? (
            <View style={{ alignItems: 'flex-start' }}>
              <Chip
                label={syncingLocation ? t('syncing') : t('syncGps')}
                active
                onPress={onSyncLocation}
                testID="mosque-sync-gps"
              />
            </View>
          ) : null}
        </View>
      ) : null}
      <View style={[styles.rowGap, { flexWrap: 'wrap' }]}>
        <T variant="small">{t('radius')}</T>
        <Chip label={`500 ${unit('m')}`} active={radius === 500} onPress={() => setRadius(500)} testID="radius-500" />
        <Chip label={`1 ${unit('km')}`} active={radius === 1000} onPress={() => setRadius(1000)} testID="radius-1000" />
        <Chip label={`2 ${unit('km')}`} active={radius === 2000} onPress={() => setRadius(2000)} testID="radius-2000" />
      </View>
      <View style={[styles.rowGap, { flexWrap: 'wrap', gap: 8 }]} testID="mosque-kind-filter">
        {([['all', 'mosqueFilterAll'], ['masjid', 'mosqueFilterMasjid'], ['musholla', 'mosqueFilterMusholla']] as const).map(([k, label]) => (
          <Pressable
            key={k}
            testID={`mosque-filter-${k}`}
            accessibilityRole="button"
            accessibilityState={{ selected: kindFilter === k }}
            onPress={() => { haptic.tap(); setKindFilter(k); }}
            style={[styles.kindChip, { backgroundColor: kindFilter === k ? c.primary : c.secondary, borderColor: kindFilter === k ? c.primary : c.border }]}
          >
            <T variant="small" color={kindFilter === k ? c.primaryForeground : c.secondaryForeground} style={{ fontFamily: F.medium }}>{t(label)}</T>
          </Pressable>
        ))}
      </View>
      {q.isLoading ? (
        <View style={{ gap: 10, paddingBottom: 14 }}>{[0, 1, 2].map((i) => <Skeleton key={i} h={62} />)}</View>
      ) : q.isError ? (
        <View style={{ gap: 10, alignItems: 'flex-start' }}>
          <T>{t('mosqueError')}</T>
          <View style={[styles.rowGap, { flexWrap: 'wrap' }]}>
            <Chip label={t('retry')} active onPress={() => q.refetch()} testID="mosque-retry" />
            <Chip label={t('openGoogleMaps')} active={false} onPress={openGoogleMapsSearch} testID="mosque-open-gmaps-error" />
          </View>
        </View>
      ) : places.length === 0 ? (
        <View style={[styles.empty, { borderColor: c.border }]}>
          <MaterialCommunityIcons name="map-search-outline" size={26} color={c.mutedForeground} />
          <T variant="small" style={{ textAlign: 'center' }}>{t(kindFilter === 'masjid' ? 'mosqueEmptyMasjid' : kindFilter === 'musholla' ? 'mosqueEmptyMusholla' : 'mosqueEmpty', { r: radius })}</T>
          <View style={[styles.rowGap, { flexWrap: 'wrap', justifyContent: 'center' }]}>
            {radius === 500 ? <Chip label={`1 ${unit('km')}`} active onPress={() => setRadius(1000)} testID="mosque-widen" /> : null}
            {radius === 1000 ? <Chip label={`2 ${unit('km')}`} active onPress={() => setRadius(2000)} testID="mosque-widen-2km" /> : null}
            <Chip label={t('openGoogleMaps')} active={radius === 2000} onPress={openGoogleMapsSearch} testID="mosque-open-gmaps-empty" />
          </View>
        </View>
      ) : (
        <View style={{ gap: 10, paddingBottom: 14 }}>
          {places.slice(0, 25).map((m) => (
            <View key={m.id} style={[styles.mosqueRow, { borderColor: c.border }]} testID={`mosque-${m.id}`}>
              <View style={[styles.iconWell, { backgroundColor: c.primarySoft }]}>
                <MaterialCommunityIcons name={m.kind === 'musholla' ? 'home-heart' : 'mosque'} size={22} color={c.primary} />
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                {m.name
                  ? <T numberOfLines={1} ellipsizeMode="tail" style={{ fontFamily: F.medium, writingDirection: 'ltr', textAlign: isRTL ? 'right' : 'left' }}>{`\u2066${m.name}\u2069`}</T>
                  : <T numberOfLines={1} ellipsizeMode="tail" style={{ fontFamily: F.medium }}>{t('unnamedMosque')}</T>}
                <T variant="small" color={c.primary}>{t(m.kind === 'musholla' ? 'kindMusholla' : 'kindMasjid')}</T>
                <T variant="small">{Math.round(m.distance)} {unit('m')} · {tp('walkApprox', m.walkMin, { m: m.walkMin })}</T>
              </View>
              <Pressable testID={`mosque-directions-${m.id}`} accessibilityRole="button" accessibilityLabel={`${t('directions')}${m.name ? ` · ${m.name}` : ''}`} onPress={() => openDirections(m.lat, m.lng)} style={[styles.walkBtn, { backgroundColor: c.primarySoft }]}>
                <MaterialCommunityIcons name="walk" size={16} color={c.primary} />
                <T variant="small" color={c.primary} style={{ fontFamily: F.bold }}>{t('directions')}</T>
              </Pressable>
            </View>
          ))}
        </View>
      )}
      <T variant="small" style={{ fontSize: 11 }}>{t('etaNote')} © OpenStreetMap contributors</T>
    </Sheet>
  );
}

/** Live compass with disclosed manual bearing slider on sensorless devices. */
export function QiblaCompass({ size = 240, active = true }: { size?: number; active?: boolean }) {
  const c = useColors();
  const { t, settings, isRTL } = useApp();
  const bearing = qiblaBearing(settings.location.lat, settings.location.lng);
  const { source, heading, setManual } = useHeading(active);
  const rot = useRef(new Animated.Value(0)).current;
  const last = useRef(0);
  useEffect(() => {
    let target = -heading;
    while (target - last.current > 180) target -= 360;
    while (target - last.current < -180) target += 360;
    last.current = target;
    Animated.timing(rot, { toValue: target, duration: 160, useNativeDriver: ND }).start();
  }, [heading, rot]);
  const diff = Math.abs((((bearing - heading) % 360) + 540) % 360 - 180);
  const aligned = diff < 5;
  const alignedRef = useRef(false);
  useEffect(() => {
    if (aligned && !alignedRef.current) haptic.success();
    alignedRef.current = aligned;
  }, [aligned]);
  const dirs = [t('dirN'), t('dirE'), t('dirS'), t('dirW')];

  return (
    <View style={{ alignItems: 'center', gap: 12, alignSelf: 'stretch' }}>
      <View style={{ width: size, height: size + 14, alignItems: 'center', justifyContent: 'flex-end' }} testID="qibla-compass">
        <View style={[styles.pointer, { borderBottomColor: aligned ? c.sage : c.primary }]} />
        <Animated.View style={[{ width: size, height: size, borderRadius: size / 2, borderWidth: 1, borderColor: aligned ? c.sage : c.border, backgroundColor: c.card },
          { transform: [{ rotate: rot.interpolate({ inputRange: [-360, 360], outputRange: ['-360deg', '360deg'] }) }] }]}>
          {dirs.map((d, i) => (
            <View key={i} style={[StyleSheet.absoluteFill, { alignItems: 'center', transform: [{ rotate: `${i * 90}deg` }] }]}>
              <View style={{ marginTop: 6, minWidth: 28, alignItems: 'center', transform: [{ rotate: `${-i * 90}deg` }] }}>
                <T variant="small" color={i === 0 ? c.primary : c.textSoft} style={{ fontFamily: isRTL ? F.arabicBold : F.bold, fontSize: isRTL ? 17 : 13, lineHeight: isRTL ? 26 : 18, textAlign: 'center' }}>{d}</T>
              </View>
            </View>
          ))}
          <View style={[StyleSheet.absoluteFill, { alignItems: 'center', transform: [{ rotate: `${bearing}deg` }] }]}>
            <MaterialCommunityIcons name="cube" size={18} color={c.primary} style={{ marginTop: size * 0.13 }} />
            <View style={{ width: 2, height: size * 0.3, backgroundColor: c.primary, opacity: 0.45 }} />
          </View>
        </Animated.View>
      </View>
      <T variant="title" style={{ textAlign: 'center' }}>{t('qiblaBearing', { d: Math.round(bearing) })}</T>
      <T variant="small" style={{ textAlign: 'center' }}>{t('heading', { d: Math.round(heading) })} · {source === 'sensor' ? t('sensorSource') : t('manualSource')}</T>
      <T variant="small" color={aligned ? c.sage : c.mutedForeground} style={{ textAlign: 'center', fontFamily: F.medium }}>{aligned ? t('aligned') : t('turnToward')}</T>
      {source === 'manual' ? (
        <View style={{ alignSelf: 'stretch', gap: 6 }}>
          <T variant="small">{t('sensorUnavailable')}</T>
          <Slider testID="heading-slider" accessibilityLabel={t('manualSource')} minimumValue={0} maximumValue={359} step={1} value={heading} onValueChange={setManual}
            minimumTrackTintColor={c.primary} maximumTrackTintColor={c.border} thumbTintColor={c.primary} />
        </View>
      ) : null}
      <T variant="small" style={{ textAlign: 'center', fontSize: 12 }}>{t('compassDisclaimer')}</T>
    </View>
  );
}

export function QiblaSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const c = useColors();
  const { t, settings } = useApp();
  const km = kmToMakkah(settings.location.lat, settings.location.lng);
  return (
    <Sheet visible={visible} onClose={onClose} testID="qibla-sheet" scroll
      footer={<Btn kind="ghost" label={t('close')} onPress={onClose} testID="qibla-close" />}>
      <View style={styles.rowGap}>
        <T variant="title" style={{ flex: 1 }}>{t('qiblaTitle')}</T>
        <T variant="small" color={c.primary} style={{ fontFamily: F.medium }}>{t('distanceMakkah', { km: km.toLocaleString() })}</T>
      </View>
      <T variant="small">{t('qiblaSheetNote')}</T>
      {visible ? <QiblaCompass size={220} /> : null}
    </Sheet>
  );
}

/** Siraj: a small lantern whose light breathes in slowly. */
export function Lantern({ size = 72 }: { size?: number }) {
  const c = useColors();
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(v, { toValue: 1, duration: 1400, easing: Easing.out(Easing.cubic), useNativeDriver: ND }).start(() => {
      Animated.loop(Animated.sequence([
        Animated.timing(v, { toValue: 0.7, duration: 2400, easing: Easing.inOut(Easing.sin), useNativeDriver: ND }),
        Animated.timing(v, { toValue: 1, duration: 2400, easing: Easing.inOut(Easing.sin), useNativeDriver: ND }),
      ])).start();
    });
  }, [v]);
  return (
    <View style={{ width: size * 2, height: size * 2, alignItems: 'center', justifyContent: 'center' }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Animated.View style={{ position: 'absolute', width: size * 2, height: size * 2, borderRadius: size, backgroundColor: c.primary,
        opacity: v.interpolate({ inputRange: [0, 1], outputRange: [0, 0.16] }), transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1] }) }] }} />
      <Animated.View style={{ position: 'absolute', width: size, height: size, borderRadius: size / 2, backgroundColor: c.gold,
        opacity: v.interpolate({ inputRange: [0, 1], outputRange: [0, 0.22] }) }} />
      <MaterialCommunityIcons name="lamp" size={size * 0.62} color={c.primary} />
    </View>
  );
}

export { PRAYERS };

const styles = StyleSheet.create({
  orbWrap: { position: 'absolute', width: 0, height: 0, alignItems: 'center', justifyContent: 'center' },
  orbHalo: { position: 'absolute', width: 40, height: 40, borderRadius: 20 },
  orb: { width: 16, height: 16, borderRadius: 8, borderWidth: 2 },
  moonOrb: { width: 22, height: 22, borderRadius: 11, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  strip: { flexDirection: 'row', gap: 6 },
  tile: { flex: 1, alignItems: 'center', gap: 3, paddingVertical: 10, borderRadius: 16, borderWidth: StyleSheet.hairlineWidth, minHeight: 72 },
  cornerDot: { position: 'absolute', top: 7, right: 7, width: 6, height: 6, borderRadius: 3 },
  snoozeDot: { position: 'absolute', top: 7, start: 7, width: 6, height: 6, borderRadius: 3 },
  methodRow: { flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 12 },
  notice: { borderWidth: 1, borderRadius: 18, padding: 16, gap: 10 },
  rowGap: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  iconWell: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  statusPill: { flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 9, alignSelf: 'flex-start' },
  dot: { width: 7, height: 7, borderRadius: 4 },
  empty: { borderWidth: 1, borderStyle: 'dashed', borderRadius: 18, padding: 22, alignItems: 'center', gap: 10 },
  kindChip: { minHeight: 44, paddingHorizontal: 16, borderRadius: 999, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  mosqueRow: { flexDirection: 'row', alignItems: 'center', gap: 10, borderBottomWidth: StyleSheet.hairlineWidth, paddingVertical: 10 },
  walkBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 8, minHeight: 44, borderRadius: 999 },
  pointer: { position: 'absolute', top: 0, width: 0, height: 0, borderLeftWidth: 8, borderRightWidth: 8, borderBottomWidth: 12, borderLeftColor: 'transparent', borderRightColor: 'transparent' },
});
