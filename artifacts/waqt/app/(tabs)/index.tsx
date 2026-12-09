import React, { useEffect, useMemo, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import * as Linking from 'expo-linking';
import { Feather, MaterialCommunityIcons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { PrayerRecord, useApp } from '@/context/AppContext';
import { useColors } from '@/hooks/useColors';
import { isFridayFor, usePrayerTimes } from '@/hooks/usePrayerTimes';
import { useLocationSync } from '@/hooks/useLocationSync';
import { APK_URL } from '@/lib/links';
import { hasNativeAndroidGuard, syncNativeGuard, WaqtGuard } from '@/lib/nativeGuard';
import { clockTime, formatCountdown, kmToMakkah, localDate, METHOD_SHORT, METHODS, PrayerWindow } from '@/lib/prayer';
import { haptic } from '@/lib/haptics';
import { Btn, Card, dirProps, F, FadeIn, Skeleton, T, useWebInsets } from '@/components/ui';
import { AmbientGlow, LocationNotice, MethodSheet, MosqueSheet, PrayerDetailSheet, PrayerTiles, QiblaSheet, SunArc, useSky } from '@/components/prayer';

export default function NowScreen() {
  const c = useColors();
  const { t, settings, records, snoozes, focus, clearSnooze, saveRecord, isRTL } = useApp();
  const { top, bottom } = useWebInsets();
  const { now, schedule, today, loading, error, isCached, refetch, fetching } = usePrayerTimes();
  const loc = useLocationSync();
  const [mosqueOpen, setMosqueOpen] = useState(false);

  useEffect(() => {
    syncNativeGuard(settings, today);
  }, [settings, today]);
  const [methodOpen, setMethodOpen] = useState(false);
  const [qiblaOpen, setQiblaOpen] = useState(false);
  const [detail, setDetail] = useState<PrayerWindow | null>(null);

  const recMap = useMemo(() => new Map<string, PrayerRecord>(records.map((r) => [r.id, r])), [records]);
  const target = schedule?.active ?? schedule?.upcoming ?? null;
  const friday = isFridayFor(target, settings.fridayPreview);
  const jumuah = friday && settings.gender === 'brother';
  const liveSnooze = snoozes.find((s) => s.until > now && target && s.prayer === target.prayer && s.dayKey === target.dayKey) ?? null;
  const pName = (p: string) => (p === 'dhuhr' && jumuah ? t('jumuah') : t(p as 'fajr'));
  const authority = METHOD_SHORT[settings.method] ?? METHODS.find((m) => m.id === settings.method)?.name ?? `#${settings.method}`;
  const place = settings.location.source === 'reference' ? 'Jakarta' : settings.location.label;
  const km = kmToMakkah(settings.location.lat, settings.location.lng);
  const sky = useSky(target?.prayer);

  let progress = 0;
  let headline = '';
  let countdown = '';
  if (schedule) {
    if (schedule.active) {
      const w = schedule.active;
      progress = (now - w.start) / (w.end - w.start);
      headline = w.prayer === 'fajr' ? t('shuruqIn') : t('closesIn', { p: pName(w.prayer) });
      countdown = formatCountdown(w.end - now);
    } else if (schedule.upcoming) {
      const w = schedule.upcoming;
      const prev = schedule.windows.filter((x) => x.end <= now).pop();
      const from = prev?.end ?? now;
      progress = (now - from) / Math.max(1, w.start - from);
      headline = t('beginsIn', { p: pName(w.prayer) }) + (w.dayKey !== schedule.day.dateKey ? ` · ${t('tomorrow')}` : '');
      countdown = formatCountdown(w.start - now);
    }
  }
  const prayedCount = schedule ? schedule.windows.filter((w) => recMap.has(`${w.dayKey}:${w.prayer}`)).length : 0;
  const dateLine = today
    ? `${isRTL && today.hijriAr ? today.hijriAr : today.hijri} · ${localDate(today.times.dhuhr, settings.lang)}`
    : ' ';

  const enter = () => router.push({ pathname: '/takeover', params: { mode: 'prep' } });
  const logLate = (w: PrayerWindow) => {
    const at = Date.now();
    if (at < w.end) return; // never log a still-open or future prayer as late
    saveRecord({ id: `${w.dayKey}:${w.prayer}`, dayKey: w.dayKey, prayer: w.prayer, completedAt: at, onTime: false, congregation: null, place: null, points: 0 });
    haptic.success();
    setDetail(null);
  };

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <AmbientGlow tint={sky} height={top + 340} />
      <ScrollView contentContainerStyle={{ paddingTop: top + 10, paddingBottom: bottom + 110, paddingHorizontal: 18, gap: 12 }} showsVerticalScrollIndicator={false}>
        <FadeIn style={styles.header}>
          <View style={styles.headerTop}>
            <View {...(dirProps(false) as object)}>
              <T variant="display" style={{ fontSize: 28, lineHeight: 34, fontFamily: F.display, letterSpacing: -0.6, writingDirection: 'ltr', textAlign: 'left' }}>waqt<T variant="display" color={c.primary} style={{ fontSize: 28, fontFamily: F.display, writingDirection: 'ltr' }}>.</T></T>
            </View>
            <Pressable testID="location-pill" onPress={loc.sync} accessibilityRole="button" accessibilityLabel={t('syncGps')} style={[styles.pill, { borderColor: c.border, backgroundColor: c.card }]}>
              <Feather name={settings.location.source === 'gps' ? 'navigation' : 'map-pin'} size={12} color={c.primary} />
              <T variant="small" color={c.foreground} numberOfLines={1} style={{ maxWidth: 180, fontSize: 11.5 }}>
                {loc.status === 'syncing' ? t('syncing') : settings.location.source === 'reference' ? t('referencePill') : `${settings.location.label} · ${t('gpsTag')}`}
              </T>
            </Pressable>
          </View>
          <T variant="small">{dateLine}</T>
        </FadeIn>

        <LocationNotice status={loc.status} canAskAgain={loc.canAskAgain} onRetry={loc.sync} onSettings={loc.openSettings} onReference={loc.useReference} onDismiss={loc.dismiss} />

        {loading ? (
          <Card style={{ gap: 14 }} testID="times-loading">
            <T variant="small">{t('loadingTimes')}</T>
            <Skeleton h={150} />
            <Skeleton h={64} />
          </Card>
        ) : error && !schedule ? (
          <Card style={{ gap: 12, alignItems: 'flex-start' }} testID="times-error">
            <MaterialCommunityIcons name="cloud-off-outline" size={26} color={c.mutedForeground} />
            <T>{t('timesError')}</T>
            <Btn label={t('retry')} onPress={refetch} testID="times-retry" style={{ alignSelf: 'stretch' }} />
          </Card>
        ) : schedule ? (
          <FadeIn delay={60}>
            <Card style={{ gap: 10, paddingTop: 12, paddingHorizontal: 14, paddingBottom: 14 }} testID="arc-card">
              <View style={styles.statusRow}>
                <View style={[styles.badge, { borderColor: c.border }]}>
                  <T variant="small" color={c.foreground} style={{ fontSize: 11, fontFamily: F.medium, writingDirection: 'ltr' }}>{authority} · {place}</T>
                </View>
                <View style={{ flex: 1 }} />
                {isCached ? (
                  <Pressable testID="times-refresh" onPress={refetch} hitSlop={10} style={styles.statusRow} accessibilityLabel={t('retry')}>
                    <View style={[styles.dot, { backgroundColor: c.destructive }]} />
                    <T variant="small" style={{ fontSize: 11 }}>{t('cachedTimes')}</T>
                    <Feather name="refresh-cw" size={12} color={fetching ? c.faint : c.primary} />
                  </Pressable>
                ) : (
                  <View style={styles.statusRow}>
                    <View style={[styles.dot, { backgroundColor: c.sage }]} />
                    <T variant="small" style={{ fontSize: 11 }} color={c.foreground}>{t('prayedToday', { n: prayedCount })}</T>
                  </View>
                )}
              </View>
              <SunArc progress={progress}>
                <T variant="small" style={{ textAlign: 'center' }}>{headline}</T>
                <T variant="number" style={{ textAlign: 'center', fontSize: 42, lineHeight: 48 }}>{countdown}</T>
              </SunArc>
              <PrayerTiles schedule={schedule} records={recMap} snoozedPrayer={liveSnooze?.prayer ?? null} jumuah={jumuah} onSelect={setDetail} />
              {isCached ? <T variant="small" style={{ textAlign: 'center', fontSize: 11 }}>{t('prayedToday', { n: prayedCount })}</T> : null}
            </Card>
          </FadeIn>
        ) : null}

        <FadeIn delay={120} style={{ gap: 6 }}>
          <Btn label={t('enterPrayer')} onPress={enter} testID="lock-in"
            icon={<MaterialCommunityIcons name="lamp" size={18} color={c.primaryForeground} />} />
        </FadeIn>

        <FadeIn delay={160} style={styles.twoUp}>
          <Card onPress={() => setMosqueOpen(true)} testID="mosque-card" style={[styles.rowCard, { flex: 1.25, padding: 12 }]}>
            <MaterialCommunityIcons name="map-marker-radius-outline" size={18} color={c.primary} />
            <T variant="small" color={c.foreground} style={{ flex: 1, fontFamily: F.medium }} numberOfLines={2}>{t('nearbyMosque')}</T>
          </Card>
          <Card onPress={() => setQiblaOpen(true)} testID="qibla-chip" style={[styles.rowCard, { flex: 1, padding: 12 }]}>
            <MaterialCommunityIcons name="compass-outline" size={18} color={c.primary} />
            <T variant="small" color={c.foreground} style={{ flex: 1, fontFamily: F.medium }} numberOfLines={2}>{t('qiblaChip', { km: km.toLocaleString() })}</T>
          </Card>
        </FadeIn>

        {liveSnooze && target ? (
          <View testID="snooze-banner" style={[styles.banner, { backgroundColor: c.card, borderColor: c.border }]}>
            <MaterialCommunityIcons name="timer-sand" size={16} color={c.mutedForeground} />
            <T variant="small" color={c.foreground} style={{ flex: 1 }}>
              {t('snoozed', {
                p: pName(liveSnooze.prayer),
                r: t(liveSnooze.reason === 'driving' ? 'reasonDriving' : liveSnooze.reason === 'meeting' ? 'reasonMeeting' : 'reasonScrolling'),
                t: clockTime(liveSnooze.until),
              })}
            </T>
            <Pressable testID="snooze-clear" onPress={() => clearSnooze(liveSnooze.id)} hitSlop={8}>
              <T variant="small" color={c.primary} style={{ fontFamily: F.bold }}>{t('clear')}</T>
            </Pressable>
          </View>
        ) : null}

        {focus ? (
          <Card tone="soft" onPress={() => router.push('/focus')} testID="resume-focus" style={styles.rowCard}>
            <MaterialCommunityIcons name="meditation" size={20} color={c.primary} />
            <View style={{ flex: 1 }}>
              <T style={{ fontFamily: F.bold }}>{t('resumeFocus')}</T>
              <T variant="small">{formatCountdown(focus.endsAt - now)}</T>
            </View>
            <Feather name={isRTL ? 'chevron-left' : 'chevron-right'} size={18} color={c.primary} />
          </Card>
        ) : null}

        {friday ? (
          <FadeIn delay={200}>
            <View testID="friday-card" style={[styles.banner, { borderColor: c.border, backgroundColor: c.card }]}>
              <MaterialCommunityIcons name="moon-waning-crescent" size={18} color={c.primary} />
              <T variant="small" color={c.foreground} style={{ flex: 1 }}>{jumuah ? t('fridayBrother') : t('fridayGentle')}</T>
            </View>
          </FadeIn>
        ) : null}

        {settings.restMode && settings.gender === 'sister' ? (
          <View style={[styles.banner, { borderColor: c.border }]}>
            <View style={[styles.dot, { backgroundColor: c.sage }]} />
            <T variant="small" style={{ flex: 1 }}>{t('restBadge')}</T>
          </View>
        ) : null}

        <FadeIn delay={240}>
          <Pressable onPress={() => { haptic.tap(); router.push('/scroll'); }} testID="try-ig" accessibilityRole="button"
            style={({ pressed }) => [styles.demoRow, { borderColor: c.border, opacity: pressed ? 0.7 : 1 }]}>
            <MaterialCommunityIcons name="gesture-swipe-vertical" size={16} color={c.mutedForeground} />
            <View style={{ flex: 1, gap: 2 }}>
              <T variant="small" color={c.foreground} style={{ fontFamily: F.medium }}>{t('tryIG')}</T>
              <T variant="small" style={{ fontSize: 11 }}>{t('tryIGSub')}</T>
            </View>
            <View style={[styles.demoPill, { backgroundColor: c.secondary }]}>
              <T variant="small" style={{ fontSize: 10.5, fontFamily: F.medium }}>{t('demoPill')}</T>
            </View>
          </Pressable>
        </FadeIn>

        <FadeIn delay={280} style={styles.twoUp}>
          <Card onPress={() => setMethodOpen(true)} testID="method-card" style={{ flex: 1, gap: 4, padding: 14 }}>
            <T variant="small">{t('methodHint')}</T>
            <T variant="small" color={c.foreground} numberOfLines={2} style={{ fontFamily: F.medium, writingDirection: 'ltr' }}>{METHODS.find((m) => m.id === settings.method)?.name ?? authority}</T>
          </Card>
          <Card onPress={loc.sync} testID="gps-sync" style={{ flex: 1, gap: 4, padding: 14 }}>
            <T variant="small">{t('location')}</T>
            <View style={styles.statusRow}>
              <Feather name="crosshair" size={13} color={c.primary} />
              <T variant="small" color={c.foreground} style={{ fontFamily: F.medium }}>{loc.status === 'syncing' ? t('syncing') : t('syncGps')}</T>
            </View>
          </Card>
        </FadeIn>
        {today?.timezone ? <T variant="small" style={{ textAlign: 'center', fontSize: 11 }}>{isCached ? t('cachedTimes') : t('liveTimes')} · {today.timezone}</T> : null}
        {hasNativeAndroidGuard() ? (
          <Pressable
            testID="now-real-ig-test"
            onPress={() => {
              haptic.tap();
              WaqtGuard.getPermissions()
                .then((p) => {
                  if (p.overlay && p.accessibility) {
                    return WaqtGuard.scheduleTestAdhan(10, 'Dhuhr · Adhan').then(() => haptic.success());
                  }
                  router.push('/(tabs)/you');
                })
                .catch(() => router.push('/(tabs)/you'));
            }}
            accessibilityRole="button"
            style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 6 }}
          >
            <Feather name="shield" size={13} color={c.primary} />
            <T variant="small" color={c.primary} style={{ fontFamily: F.medium }}>
              Android Guard · Test on Real IG (10s)
            </T>
          </Pressable>
        ) : (
          <Pressable
            testID="now-download-apk"
            onPress={() => {
              haptic.tap();
              if (Platform.OS === 'web' && typeof window !== 'undefined') {
                window.open(APK_URL, '_blank', 'noopener,noreferrer');
              } else {
                void Linking.openURL(APK_URL);
              }
            }}
            accessibilityRole="link"
            style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 4, opacity: 0.8 }}
          >
            <Feather name="download" size={12} color={c.mutedForeground} />
            <T variant="small">{t('downloadApk')}</T>
          </Pressable>
        )}
      </ScrollView>
      <MosqueSheet
        visible={mosqueOpen}
        onClose={() => setMosqueOpen(false)}
        onSyncLocation={loc.sync}
        syncingLocation={loc.status === 'syncing'}
      />
      <MethodSheet visible={methodOpen} onClose={() => setMethodOpen(false)} />
      <QiblaSheet visible={qiblaOpen} onClose={() => setQiblaOpen(false)} />
      <PrayerDetailSheet window={detail} record={detail ? recMap.get(`${detail.dayKey}:${detail.prayer}`) : undefined} now={now} jumuah={jumuah}
        onClose={() => setDetail(null)} onEnter={() => { setDetail(null); enter(); }} onLogLate={logLate} />
    </View>
  );
}

const styles = StyleSheet.create({
  header: { gap: 4 },
  headerTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 11, paddingVertical: 7, borderRadius: 999, borderWidth: StyleSheet.hairlineWidth },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  badge: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  dot: { width: 6, height: 6, borderRadius: 3 },
  banner: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14, borderRadius: 16, borderWidth: StyleSheet.hairlineWidth },
  rowCard: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  twoUp: { flexDirection: 'row', gap: 10 },
  demoRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12, paddingHorizontal: 14, borderRadius: 14, borderWidth: StyleSheet.hairlineWidth, borderStyle: 'dashed' },
  demoPill: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
});
