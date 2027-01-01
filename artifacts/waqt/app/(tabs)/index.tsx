import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AppState, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Feather, MaterialCommunityIcons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { PrayerRecord, useApp } from '@/context/AppContext';
import { useColors } from '@/hooks/useColors';
import { isFridayFor, usePrayerTimes } from '@/hooks/usePrayerTimes';
import { callMinutesLeft } from '@/lib/state';
import { useLocationSync } from '@/hooks/useLocationSync';
import { hasNativeAndroidGuard, syncNativeGuard, WaqtGuard } from '@/lib/nativeGuard';
import { clockTime, formatCountdown, kmToMakkah, localDate, METHOD_SHORT, METHODS, PrayerWindow } from '@/lib/prayer';
import { haptic } from '@/lib/haptics';
import { Btn, Card, dirProps, F, FadeIn, IconBadge, SectionCard, Skeleton, T, Tag, useWebInsets } from '@/components/ui';
import { AmbientGlow, LocationNotice, MosqueSheet, PrayerDetailSheet, PrayerTiles, QiblaSheet, SunArc, useSky } from '@/components/prayer';
import { PlatformNotice } from '@/components/PlatformNotice';
import { BrandMark } from '@/components/brand/BrandMark';

export default function NowScreen() {
  const c = useColors();
  const { t, settings, devTools, records, snoozes, focus, clearSnooze, saveRecord, startFocus, logFocus, isRTL } = useApp();
  const { top, bottom } = useWebInsets();
  const { now, schedule, nativeWindows, today, loading, error, isCached, refetch, fetching } = usePrayerTimes();
  const loc = useLocationSync();
  const [mosqueOpen, setMosqueOpen] = useState(false);
  const [qiblaOpen, setQiblaOpen] = useState(false);
  const [detail, setDetail] = useState<PrayerWindow | null>(null);
  const nativeGuard = hasNativeAndroidGuard();
  const [guardReady, setGuardReady] = useState(true);
  const [guardOff, setGuardOff] = useState(false);

  const checkGuard = useCallback(() => {
    if (!nativeGuard) return;
    WaqtGuard.getPermissions()
      .then((p) => { setGuardReady(p.overlay && p.usageAccess); setGuardOff(p.overlay && !p.usageAccess); })
      .catch(() => {});
    // Wait until schedule is loaded so a pending native check-in is not cleared during initial boot.
    if (!schedule) return;
    WaqtGuard.consumePendingCheckin()
      .then((res) => {
        if (!res.pending && res.reclaimedMin <= 0) return;
        const mins = Math.max(1, res.reclaimedMin || 10);
        if (res.pending && schedule?.active) {
          const w = schedule.active;
          const at = Date.now();
          const isJum = w.prayer === 'dhuhr' && isFridayFor(w, devTools.fridayOverride) && settings.gender === 'brother';
          startFocus({
            prayer: w.prayer,
            dayKey: w.dayKey,
            windowStart: w.start,
            windowEnd: w.end,
            jumuah: isJum,
            startedAt: at - mins * 60000,
            endsAt: at,
            durationMin: mins,
          });
          router.push('/focus');
        } else if (res.reclaimedMin > 0) {
          logFocus(res.reclaimedMin);
        }
      })
      .catch(() => {});
  }, [nativeGuard, schedule, devTools.fridayOverride, settings.gender, startFocus, logFocus]);

  useEffect(() => {
    checkGuard();
    if (!nativeGuard) return;
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') checkGuard();
    });
    return () => sub.remove();
  }, [nativeGuard, checkGuard]);

  useEffect(() => {
    syncNativeGuard(settings, nativeWindows, records);
  }, [settings, nativeWindows, records]);

  const recMap = useMemo(() => new Map<string, PrayerRecord>(records.map((r) => [r.id, r])), [records]);
  const target = schedule?.active ?? schedule?.upcoming ?? null;
  const friday = isFridayFor(target, devTools.fridayOverride);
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
  const activeW = schedule?.active ?? null;
  const callLeft = activeW && !recMap.has(`${activeW.dayKey}:${activeW.prayer}`)
    ? callMinutesLeft(activeW.start, activeW.end, now)
    : null;
  const restNow = settings.restMode && settings.gender === 'sister';
  const endedW = schedule && !schedule.active && !restNow
    ? schedule.windows.filter((w) => w.dayKey === schedule.day.dateKey && w.end <= now).pop() ?? null
    : null;
  const endedOpen = endedW && !recMap.has(`${endedW.dayKey}:${endedW.prayer}`) ? endedW : null;
  const prayedCount = schedule ? schedule.windows.filter((w) => recMap.has(`${w.dayKey}:${w.prayer}`)).length : 0;
  const dateLine = today
    ? `${isRTL && today.hijriAr ? today.hijriAr : today.hijri} · ${localDate(Number.isFinite(today.times.dhuhr) ? today.times.dhuhr : today.fetchedAt, settings.lang)}`
    : ' ';

  const enter = () => router.push('/takeover');
  const logLate = (w: PrayerWindow) => {
    const at = Date.now();
    if (at < w.end) return;
    saveRecord({ id: `${w.dayKey}:${w.prayer}`, dayKey: w.dayKey, prayer: w.prayer, completedAt: at, onTime: false, congregation: null, place: null, points: 0, delayMin: null, timing: 'logged', timingFactor: 0, engineVersion: 2 });
    haptic.success();
    setDetail(null);
  };

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <AmbientGlow tint={sky} height={top + 340} />
      <ScrollView contentContainerStyle={{ paddingTop: top + 6, paddingBottom: bottom + 78, paddingHorizontal: 16, gap: 8 }} showsVerticalScrollIndicator={false} bounces={false}>
        <FadeIn style={styles.header}>
          <View style={styles.headerTop}>
            <View {...(dirProps(false) as object)}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <BrandMark size="sm" />
              <T variant="display" style={{ fontSize: 25, lineHeight: 30, fontFamily: F.display, letterSpacing: -0.6, writingDirection: 'ltr', textAlign: 'left' }}>waqt<T variant="display" color={c.primary} style={{ fontSize: 25, fontFamily: F.display, writingDirection: 'ltr' }}>.</T></T>
              </View>
            </View>
            <Pressable testID="location-pill" onPress={loc.sync} accessibilityRole="button" accessibilityLabel={t('syncGps')} style={[styles.pill, { borderColor: c.border, backgroundColor: c.card }]}>
              <Feather name={settings.location.source === 'gps' ? 'navigation' : 'map-pin'} size={12} color={c.primary} />
              <T variant="small" color={c.foreground} numberOfLines={1} style={{ maxWidth: 180, fontSize: 11.5 }}>
                {loc.status === 'syncing'
                  ? t('syncing')
                  : settings.location.source === 'reference'
                    ? t('referencePill')
                    : settings.location.source === 'gps'
                      ? `${settings.location.label} · ${t('gpsTag')}`
                      : settings.location.label}
              </T>
            </Pressable>
          </View>
          {settings.name.trim() ? (
            <T variant="small" color={c.foreground} style={{ fontFamily: F.medium, fontSize: 12.5 }}>
              {t('greetingNamed', { name: settings.name.trim() })}
            </T>
          ) : null}
          <T variant="small" style={{ fontSize: 12 }}>{dateLine}</T>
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
            <SectionCard tone="gold" style={{ gap: 8, paddingTop: 10, paddingHorizontal: 12, paddingBottom: 10 }} testID="arc-card">
              <View style={[styles.statusRow, { justifyContent: 'space-between', gap: 8 }]}>
                <View style={[styles.badge, { borderColor: c.border, flexShrink: 1, minWidth: 0 }]}>
                  <T variant="small" color={c.foreground} numberOfLines={1} ellipsizeMode="tail" style={{ fontSize: 11.5, fontFamily: F.medium, writingDirection: 'ltr' }}>{authority} · {place}</T>
                </View>
                {isCached ? (
                  <Pressable testID="times-refresh" onPress={refetch} hitSlop={12} style={[styles.statusRow, { flexShrink: 0 }]} accessibilityLabel={t('retry')}>
                    <View style={[styles.dot, { backgroundColor: c.destructive }]} />
                    <T variant="small" style={{ fontSize: 11.5 }}>{t('cachedTimes')}</T>
                    <Feather name="refresh-cw" size={12} color={fetching ? c.faint : c.primary} />
                  </Pressable>
                ) : (
                  <View style={[styles.statusRow, { flexShrink: 0 }]}>
                    <Tag tone="sage" icon="check" label={t('prayedToday', { n: prayedCount })} />
                  </View>
                )}
              </View>
              <SunArc still progress={progress} night={target?.prayer === 'isha' || target?.prayer === 'maghrib'}>
                <T variant="small" color={c.textSoft} style={{ textAlign: 'center', fontSize: 12 }}>{headline}</T>
                <T variant="number" style={{ textAlign: 'center', fontSize: 38, lineHeight: 44 }}>{countdown}</T>
                {callLeft != null ? (
                  <View testID="call-chip" style={[styles.callChip, { backgroundColor: c.badgeGold, borderColor: c.primary }]}>
                    <MaterialCommunityIcons name="lamp" size={13} color={c.primaryText} />
                    <T variant="small" color={c.foreground} style={{ fontFamily: F.medium, fontSize: 12 }}>{t('callLeft', { m: callLeft })}</T>
                  </View>
                ) : null}
              </SunArc>
              <PrayerTiles schedule={schedule} records={recMap} snoozedPrayer={liveSnooze?.prayer ?? null} jumuah={jumuah} rest={restNow} onSelect={setDetail} />
              {isCached ? <T variant="small" style={{ textAlign: 'center', fontSize: 11.5 }}>{t('prayedToday', { n: prayedCount })}</T> : null}
            </SectionCard>
          </FadeIn>
        ) : null}

        {endedOpen ? (
          <FadeIn delay={100}>
            <Pressable testID="ended-card" accessibilityRole="button" onPress={() => { haptic.tap(); setDetail(endedOpen); }} style={{ minHeight: 44 }}>
              <SectionCard tone="moon" icon="moon" title={t('endedTitle', { p: endedOpen.prayer === 'dhuhr' && isFridayFor(endedOpen, devTools.fridayOverride) && settings.gender === 'brother' ? t('jumuah') : t(endedOpen.prayer) })}>
                <T variant="small" color={c.textSoft}>{t('endedBody')}</T>
              </SectionCard>
            </Pressable>
          </FadeIn>
        ) : null}

        <FadeIn delay={120} style={{ gap: 6 }}>
          {activeW && recMap.has(`${activeW.dayKey}:${activeW.prayer}`) ? (
            <View testID="already-logged" style={[styles.banner, { backgroundColor: c.card, borderColor: c.border, minHeight: 50 }]}>
              <MaterialCommunityIcons name="check-circle-outline" size={20} color={c.primary} />
              <T color={c.foreground} style={{ flex: 1, fontFamily: F.medium }}>{t('alreadyLogged', { p: pName(activeW.prayer) })}</T>
            </View>
          ) : (
            <Btn label={t('enterPrayer')} onPress={enter} testID="lock-in" style={{ minHeight: 50 }}
              icon={<MaterialCommunityIcons name="lamp" size={19} color={c.primaryForeground} />} />
          )}
        </FadeIn>

        <FadeIn delay={160} style={styles.twoUp}>
          <Pressable testID="mosque-card" accessibilityRole="button" onPress={() => { haptic.tap(); setMosqueOpen(true); }} style={{ flex: 1.25, minHeight: 44 }}>
            <SectionCard tone="gold" style={[styles.quick, { flex: 1 }]}>
              <View style={[styles.quickRow, { flexDirection: 'row' }]}>
                <IconBadge tone="gold" icon="mosque" lib="mci" />
                <T variant="small" color={c.foreground} style={{ flex: 1, fontFamily: F.medium }} numberOfLines={2}>{t('nearbyMosque')}</T>
              </View>
            </SectionCard>
          </Pressable>
          <Pressable testID="qibla-chip" accessibilityRole="button" onPress={() => { haptic.tap(); setQiblaOpen(true); }} style={{ flex: 1, minHeight: 44 }}>
            <SectionCard tone="moon" style={[styles.quick, { flex: 1 }]}>
              <View style={[styles.quickRow, { flexDirection: 'row' }]}>
                <IconBadge tone="moon" icon="compass-outline" lib="mci" />
                <T variant="small" color={c.foreground} style={{ flex: 1, fontFamily: F.medium }} numberOfLines={3}>{t('qiblaChip', { km: km.toLocaleString() })}</T>
              </View>
            </SectionCard>
          </Pressable>
        </FadeIn>

        {liveSnooze && target ? (
          <View testID="snooze-banner" style={[styles.banner, { backgroundColor: c.card, borderColor: c.border }]}>
            <MaterialCommunityIcons name="timer-sand" size={16} color={c.textSoft} />
            <T variant="small" color={c.foreground} style={{ flex: 1 }}>
              {t('snoozed', {
                p: pName(liveSnooze.prayer),
                r: t(liveSnooze.reason === 'driving' ? 'reasonDriving' : liveSnooze.reason === 'meeting' ? 'reasonMeeting' : 'reasonScrolling'),
                t: clockTime(liveSnooze.until),
              })}
            </T>
            <Pressable testID="snooze-clear" onPress={() => clearSnooze(liveSnooze.id)} hitSlop={14} style={{ minHeight: 44, justifyContent: 'center' }}>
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
            <SectionCard testID="friday-card" tone="gold" style={{ padding: 14 }}>
              <View style={[styles.quickRow, { flexDirection: 'row' }]}>
                <IconBadge tone="gold" icon="moon-waning-crescent" lib="mci" />
                <T variant="small" color={c.foreground} style={{ flex: 1 }}>{jumuah ? t('fridayBrother') : t('fridayGentle')}</T>
              </View>
            </SectionCard>
          </FadeIn>
        ) : null}

        {restNow ? <Tag tone="moon" icon="moon" label={t('restBadge')} /> : null}

        {nativeGuard && !guardReady ? (
          <FadeIn delay={220}>
            <Card
              testID="now-setup-blocker"
              onPress={() => {
                haptic.tap();
                if (guardOff && settings.onboarded) void WaqtGuard.openUsageAccessSettings();
                else router.push({ pathname: '/onboarding', params: { step: 'blocker' } });
              }}
              style={[styles.rowCard, { borderColor: c.primary }]}
            >
              <Feather name="shield" size={18} color={c.primary} />
              <View style={{ flex: 1, gap: 2 }}>
                <T variant="small" color={c.foreground} style={{ fontFamily: F.medium }}>{t(guardOff ? 'guardOffTitle' : 'setupBlockerTitle')}</T>
                <T variant="small">{t(guardOff ? 'guardOffSub' : 'setupBlockerSub')}</T>
              </View>
              <Feather name={isRTL ? 'chevron-left' : 'chevron-right'} size={18} color={c.primary} />
            </Card>
          </FadeIn>
        ) : null}

        {!nativeGuard ? <PlatformNotice testID="now-platform-notice" /> : null}

        {today?.timezone ? <T variant="small" style={{ textAlign: 'center', fontSize: 12 }}>{isCached ? t('cachedTimes') : t('liveTimes')} · {today.timezone}</T> : null}
      </ScrollView>
      <MosqueSheet
        visible={mosqueOpen}
        onClose={() => setMosqueOpen(false)}
        onSyncLocation={loc.sync}
        syncingLocation={loc.status === 'syncing'}
      />
      <QiblaSheet visible={qiblaOpen} onClose={() => setQiblaOpen(false)} />
      <PrayerDetailSheet window={detail} record={detail ? recMap.get(`${detail.dayKey}:${detail.prayer}`) : undefined} now={now} jumuah={jumuah}
        onClose={() => setDetail(null)} onEnter={() => { setDetail(null); enter(); }} onLogLate={logLate} />
    </View>
  );
}

const styles = StyleSheet.create({
  header: { gap: 4 },
  headerTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 11, paddingVertical: 8, minHeight: 36, borderRadius: 999, borderWidth: StyleSheet.hairlineWidth },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  badge: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  dot: { width: 6, height: 6, borderRadius: 3 },
  banner: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14, borderRadius: 16, borderWidth: StyleSheet.hairlineWidth },
  rowCard: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  twoUp: { flexDirection: 'row', gap: 10 },
  quick: { padding: 12 },
  quickRow: { alignItems: 'center', gap: 10 },
  callChip: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 28, paddingHorizontal: 10, borderRadius: 999, borderWidth: StyleSheet.hairlineWidth, marginTop: 2 },
});
