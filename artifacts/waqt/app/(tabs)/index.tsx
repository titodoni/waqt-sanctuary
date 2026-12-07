import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Feather, MaterialCommunityIcons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useApp } from '@/context/AppContext';
import { useColors } from '@/hooks/useColors';
import { isFridayFor, usePrayerTimes } from '@/hooks/usePrayerTimes';
import { useLocationSync } from '@/hooks/useLocationSync';
import { clockTime, formatCountdown, METHODS } from '@/lib/prayer';
import { Btn, Card, F, FadeIn, Skeleton, T, useWebInsets } from '@/components/ui';
import { LocationNotice, MethodSheet, MosqueSheet, PrayerStrip, SunArc } from '@/components/prayer';

export default function NowScreen() {
  const c = useColors();
  const { t, settings, records, snoozes, focus, clearSnooze } = useApp();
  const { top, bottom } = useWebInsets();
  const { now, schedule, today, loading, error, isCached, refetch, fetching } = usePrayerTimes();
  const loc = useLocationSync();
  const [mosqueOpen, setMosqueOpen] = useState(false);
  const [methodOpen, setMethodOpen] = useState(false);

  const doneIds = useMemo(() => new Set(records.map((r) => r.id)), [records]);
  const target = schedule?.active ?? schedule?.upcoming ?? null;
  const friday = isFridayFor(target, settings.fridayPreview);
  const jumuah = friday && settings.gender === 'brother';
  const liveSnooze = snoozes.find((s) => s.until > now && target && s.prayer === target.prayer && s.dayKey === target.dayKey) ?? null;
  const pName = (p: string) => (p === 'dhuhr' && jumuah ? t('jumuah') : t(p as 'fajr'));
  const methodName = METHODS.find((m) => m.id === settings.method)?.name ?? `#${settings.method}`;

  let progress = 0;
  let headline = '';
  let countdown = '';
  if (schedule) {
    if (schedule.active) {
      const w = schedule.active;
      progress = (now - w.start) / (w.end - w.start);
      headline = t('closesIn', { p: pName(w.prayer) });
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
  const activeDone = schedule?.active ? doneIds.has(`${schedule.active.dayKey}:${schedule.active.prayer}`) : false;

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <ScrollView contentContainerStyle={{ paddingTop: top + 14, paddingBottom: bottom + 110, paddingHorizontal: 20, gap: 16 }} showsVerticalScrollIndicator={false}>
        <FadeIn style={styles.header}>
          <View style={{ flex: 1, gap: 4 }}>
            <T variant="display" style={{ fontSize: 30 }}>waqt<T variant="display" color={c.primary} style={{ fontSize: 30 }}>.</T></T>
            <T variant="small">{today ? `${today.hijri} · ${today.gregorian}` : ' '}</T>
          </View>
          <Pressable testID="location-pill" onPress={loc.sync} style={[styles.pill, { borderColor: c.border, backgroundColor: c.card }]}>
            <Feather name={settings.location.source === 'gps' ? 'navigation' : 'map-pin'} size={12} color={c.primary} />
            <T variant="small" color={c.foreground} numberOfLines={1} style={{ maxWidth: 150, fontSize: 11.5 }}>
              {settings.location.source === 'reference' ? t('referenceLocation') : `${settings.location.label} · ${t('gpsTag')}`}
            </T>
          </Pressable>
        </FadeIn>

        <LocationNotice status={loc.status} canAskAgain={loc.canAskAgain} onRetry={loc.sync} onSettings={loc.openSettings} onReference={loc.useReference} onDismiss={loc.dismiss} />

        {loading ? (
          <Card style={{ gap: 14 }} testID="times-loading">
            <T variant="small">{t('loadingTimes')}</T>
            <Skeleton h={150} />
            <Skeleton h={60} />
          </Card>
        ) : error && !schedule ? (
          <Card style={{ gap: 12, alignItems: 'flex-start' }} testID="times-error">
            <MaterialCommunityIcons name="cloud-off-outline" size={26} color={c.mutedForeground} />
            <T>{t('timesError')}</T>
            <T variant="small">{error.message}</T>
            <Btn label={t('retry')} onPress={refetch} testID="times-retry" style={{ alignSelf: 'stretch' }} />
          </Card>
        ) : schedule ? (
          <FadeIn delay={80}>
            <Card style={{ gap: 18, paddingTop: 14 }} testID="arc-card">
              <View style={styles.statusRow}>
                <View style={[styles.dot, { backgroundColor: isCached ? c.destructive : c.calm }]} />
                <T variant="small" style={{ flex: 1, fontSize: 11.5 }}>
                  {isCached ? t('cachedTimes') : t('liveTimes')} · {today?.timezone}
                </T>
                {isCached ? (
                  <Pressable testID="times-refresh" onPress={refetch} hitSlop={10}>
                    <Feather name="refresh-cw" size={14} color={fetching ? c.faint : c.primary} />
                  </Pressable>
                ) : null}
              </View>
              <SunArc progress={progress}>
                <T variant="small" style={{ textAlign: 'center' }}>{headline}</T>
                <T variant="number" style={{ textAlign: 'center' }}>{countdown}</T>
                {activeDone ? <T variant="label" color={c.primary} style={{ textAlign: 'center' }}>{t('prayedOnTime')}</T> : null}
              </SunArc>
              <PrayerStrip schedule={schedule} doneIds={doneIds} snoozedPrayer={liveSnooze?.prayer ?? null} jumuah={jumuah} />
              {settings.restMode && settings.gender === 'sister' ? (
                <T variant="small" color={c.calm} style={{ textAlign: 'center' }}>{t('restBadge')}</T>
              ) : null}
              {settings.fridayPreview ? <T variant="small" color={c.primary} style={{ textAlign: 'center' }}>{t('fridayPreviewOn')}</T> : null}
            </Card>
          </FadeIn>
        ) : null}

        {liveSnooze && target ? (
          <View testID="snooze-banner" style={[styles.banner, { backgroundColor: c.card, borderColor: c.calm }]}>
            <MaterialCommunityIcons name="timer-sand" size={18} color={c.calm} />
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
            <MaterialCommunityIcons name="meditation" size={22} color={c.primary} />
            <View style={{ flex: 1 }}>
              <T style={{ fontFamily: F.bold }}>{t('resumeFocus')}</T>
              <T variant="small">{formatCountdown(focus.endsAt - now)}</T>
            </View>
            <Feather name="chevron-right" size={18} color={c.primary} />
          </Card>
        ) : null}

        <FadeIn delay={160} style={{ gap: 10 }}>
          <Btn label={t('lockIn')} onPress={() => router.push({ pathname: '/takeover', params: { mode: 'prep' } })} testID="lock-in"
            icon={<MaterialCommunityIcons name="lock-outline" size={18} color={c.primaryForeground} />} />
          <T variant="small" style={{ textAlign: 'center' }}>{t('lockInSub')}</T>
        </FadeIn>

        <FadeIn delay={220}>
          <Card onPress={() => router.push('/scroll')} testID="try-ig" style={styles.rowCard}>
            <View style={[styles.iconWell, { backgroundColor: c.secondary }]}>
              <MaterialCommunityIcons name="gesture-swipe-vertical" size={20} color={c.foreground} />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <T style={{ fontFamily: F.medium }}>{t('tryIG')}</T>
              <T variant="small">{t('tryIGSub')}</T>
            </View>
            <Feather name="chevron-right" size={18} color={c.mutedForeground} />
          </Card>
        </FadeIn>

        <FadeIn delay={280}>
          <Card onPress={() => setMosqueOpen(true)} testID="mosque-card" style={styles.rowCard}>
            <View style={[styles.iconWell, { backgroundColor: c.primarySoft }]}>
              <MaterialCommunityIcons name="map-marker-radius-outline" size={20} color={c.primary} />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <T style={{ fontFamily: F.medium }}>{t('nearbyMosque')}</T>
              <T variant="small">{t('nearbyMosqueSub')}</T>
            </View>
            <Feather name="chevron-right" size={18} color={c.mutedForeground} />
          </Card>
        </FadeIn>

        <FadeIn delay={340} style={styles.twoUp}>
          <Card onPress={() => setMethodOpen(true)} testID="method-card" style={{ flex: 1, gap: 6 }}>
            <T variant="label">{t('method')}</T>
            <T variant="small" color={c.foreground} numberOfLines={2}>{methodName}</T>
          </Card>
          <Card onPress={loc.sync} testID="gps-sync" style={{ flex: 1, gap: 6 }}>
            <T variant="label">{t('location')}</T>
            <View style={styles.statusRow}>
              <Feather name="crosshair" size={14} color={c.primary} />
              <T variant="small" color={c.foreground}>{loc.status === 'syncing' ? t('syncing') : t('syncGps')}</T>
            </View>
          </Card>
        </FadeIn>
      </ScrollView>
      <MosqueSheet visible={mosqueOpen} onClose={() => setMosqueOpen(false)} />
      <MethodSheet visible={methodOpen} onClose={() => setMethodOpen(false)} />
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 11, paddingVertical: 7, borderRadius: 999, borderWidth: 1, marginTop: 6 },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  dot: { width: 7, height: 7, borderRadius: 4 },
  banner: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14, borderRadius: 16, borderWidth: 1 },
  rowCard: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  iconWell: { width: 42, height: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  twoUp: { flexDirection: 'row', gap: 12 },
});
