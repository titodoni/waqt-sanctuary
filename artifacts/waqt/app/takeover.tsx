import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { SnoozeReason, uid, useApp } from '@/context/AppContext';
import { useColors } from '@/hooks/useColors';
import { isFridayFor, usePrayerTimes } from '@/hooks/usePrayerTimes';
import { formatCountdown } from '@/lib/prayer';
import { SCRIPTURE } from '@/lib/i18n';
import { useRotatingVerse } from '@/lib/islamicContent';
import { haptic } from '@/lib/haptics';
import { hasNativeAndroidGuard } from '@/lib/nativeGuard';
import { Btn, Chip, F, FadeIn, ScriptureCard, Sheet, Skeleton, T, useWebInsets } from '@/components/ui';
import { AmbientGlow, useSky } from '@/components/prayer';
import { BrandMark } from '@/components/brand/BrandMark';
import { Lamp } from '@/components/Lamp';

const REGULAR = [5, 10, 15, 20, 30];
const JUMUAH = [15, 30, 45, 60];
const HOLD_MS = 5000;
/** Product rule: a snooze lasts 5 minutes (matches the native overlay's addSnooze5Min). */
const SNOOZE_MIN = 5;

function goHome() {
  if (router.canDismiss()) router.dismissAll();
  else router.replace('/');
}

export default function TakeoverScreen() {
  const c = useColors();
  const params = useLocalSearchParams<{ app?: string }>();
  const openedApp = typeof params.app === 'string' && params.app.trim() ? params.app.trim().slice(0, 40) : null;
  const { t, settings, devTools, records, startFocus, addSnooze } = useApp();
  const { top, bottom } = useWebInsets();
  const { now, schedule, loading } = usePrayerTimes();

  const active = schedule?.active ?? null;
  const target = active ?? schedule?.upcoming ?? null;
  const alreadyLogged = !!active && records.some((r) => r.id === `${active.dayKey}:${active.prayer}`);
  useEffect(() => { if (alreadyLogged) goHome(); }, [alreadyLogged]);
  const jumuah = !!target && target.prayer === 'dhuhr' && isFridayFor(target, devTools.fridayOverride) && settings.gender === 'brother';
  const options = jumuah ? JUMUAH : REGULAR;
  const [duration, setDuration] = useState<number>(jumuah ? 30 : 10);
  useEffect(() => { setDuration(jumuah ? 30 : 10); }, [jumuah]);
  const sky = useSky(target?.prayer);

  const pName = target ? (jumuah ? t('jumuah') : t(target.prayer)) : '';

  // press-and-hold snooze, with reflective phases and gentle haptics
  const hold = useRef(new Animated.Value(0)).current;
  const [holding, setHolding] = useState(false);
  const [phase, setPhase] = useState(0);
  const [reasonOpen, setReasonOpen] = useState(false);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const clearTimers = () => { timers.current.forEach(clearTimeout); timers.current = []; };
  useEffect(() => clearTimers, []);

  const pressIn = () => {
    setHolding(true);
    setPhase(0);
    haptic.soft();
    clearTimers();
    timers.current.push(setTimeout(() => { setPhase(1); haptic.tap(); }, 2000));
    timers.current.push(setTimeout(() => { setPhase(2); haptic.soft(); }, 4000));
    Animated.timing(hold, { toValue: 1, duration: HOLD_MS, easing: Easing.linear, useNativeDriver: false }).start(({ finished }) => {
      if (finished) {
        clearTimers();
        haptic.firm();
        setHolding(false);
        setReasonOpen(true);
        hold.setValue(0);
      }
    });
  };
  const pressOut = () => {
    clearTimers();
    hold.stopAnimation();
    setHolding(false);
    setPhase(0);
    Animated.timing(hold, { toValue: 0, duration: 260, useNativeDriver: false }).start();
  };

  const chooseReason = (r: SnoozeReason) => {
    if (!target) { setReasonOpen(false); goHome(); return; }
    addSnooze({ id: uid(), dayKey: target.dayKey, prayer: target.prayer, reason: r, at: Date.now(), until: Date.now() + SNOOZE_MIN * 60000 });
    haptic.warn();
    setReasonOpen(false);
    goHome();
  };

  const begin = () => {
    const startedAt = Date.now();
    startFocus({
      prayer: active?.prayer ?? null,
      dayKey: active?.dayKey ?? null,
      windowStart: active?.start ?? null,
      windowEnd: active?.end ?? null,
      jumuah: !!active && jumuah,
      startedAt,
      endsAt: startedAt + duration * 60000,
      durationMin: duration,
    });
    haptic.success();
    router.replace('/focus');
  };

  const { height: winH } = useWindowDimensions();
  const fallbackVerse = jumuah ? SCRIPTURE.jumuah9 : SCRIPTURE.nisa103;
  const verse = useRotatingVerse(settings.lang, fallbackVerse, { jumuah });
  const holdText = !holding ? t('holdSnooze') : phase === 0 ? t('holdP1') : phase === 1 ? t('holdP2') : t('holdP3');

  return (
    <View style={{ flex: 1, backgroundColor: c.background }} testID="takeover-screen">
      <AmbientGlow tint={sky} height={top + 300} />

      <View style={{ flex: 1, paddingTop: top + 6, paddingHorizontal: 20, gap: 8 }}>
        <View style={styles.topRow}>
          <View style={[styles.badge, { borderColor: c.border }]}>
            <T variant="small" color={c.textSoft} style={{ fontSize: 11.5, fontFamily: F.medium }}>{t('prepBadge')}</T>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }} testID="takeover-brand">
            <BrandMark size="sm" />
            <Text style={{ fontFamily: F.displayBold, fontSize: 17, color: c.foreground, letterSpacing: -0.4, writingDirection: 'ltr' }}>waqt<Text style={{ color: c.primary }}>.</Text></Text>
          </View>
          <Pressable testID="takeover-close" onPress={goHome} hitSlop={12} accessibilityRole="button" style={{ minHeight: 40, minWidth: 40, justifyContent: 'center', alignItems: 'flex-end' }}>
            <T variant="small" color={c.textSoft}>{t('notNow')}</T>
          </Pressable>
        </View>

        {loading ? (
          <Skeleton h={90} />
        ) : (
          <FadeIn style={{ alignItems: 'center', gap: 4 }}>
            <View style={{ width: 64, height: 64, alignItems: 'center', justifyContent: 'center' }} testID="takeover-lamp">
              {target ? (
                <Lamp state="first" size={56} next ignite />
              ) : (
                <MaterialCommunityIcons name="moon-waning-crescent" size={38} color={c.primary} />
              )}
            </View>
            <T variant="display" style={{ textAlign: 'center', fontSize: winH < 720 ? 28 : 32, lineHeight: winH < 720 ? 34 : 38 }}>
              {target ? (active ? t('itsTime', { p: pName }) : t('prepareFor', { p: pName })) : t('noSession')}
            </T>
            {openedApp ? <T variant="small" style={{ textAlign: 'center', maxWidth: 300, fontSize: 12 }}>{t('openedApp', { a: openedApp })}</T> : null}
            {target ? (
              <View style={[styles.appChip, { backgroundColor: c.cardRaised, borderColor: c.border }]} testID="takeover-chip">
                <T variant="small" color={c.textSoft} numberOfLines={1} style={{ fontVariant: ['tabular-nums'], textAlign: 'center', fontSize: 12 }}>
                  {openedApp ? `${openedApp} · ` : ''}
                  {active
                    ? `${active.prayer === 'fajr' ? t('shuruqIn') : t('closesIn', { p: pName })} ${formatCountdown(active.end - now)}`
                    : `${t('beginsIn', { p: pName })} ${formatCountdown(target.start - now)}`}
                </T>
              </View>
            ) : null}
          </FadeIn>
        )}

        <View style={{ gap: 6 }}>
          <T variant="small" style={{ fontSize: 12 }}>{t('duration')}</T>
          <View style={styles.chips}>
            {options.map((m) => {
              const on = duration === m;
              return (
                <Pressable
                  key={m}
                  testID={`duration-${m}`}
                  accessibilityRole="button"
                  accessibilityState={{ selected: on }}
                  onPress={() => { haptic.tap(); setDuration(m); }}
                  style={[styles.durChip, { backgroundColor: on ? c.primary : c.secondary, borderColor: on ? c.primary : c.border }]}
                >
                  <T variant="small" numberOfLines={1} color={on ? c.primaryForeground : c.secondaryForeground} style={{ fontFamily: on ? F.bold : F.medium, fontSize: 12.5 }}>
                    {t('minutes', { n: m })}
                  </T>
                </Pressable>
              );
            })}
          </View>
        </View>

        {!active && !loading ? <T variant="small" style={{ textAlign: 'center', fontSize: 12 }}>{t('noWindowNote')}</T> : null}

        {/* Bounded flexible scripture region: fits without scrolling for normal verses, scrolls only if an unusually long ayah exceeds available space */}
        <FadeIn delay={150} style={{ flex: 1, minHeight: 0, justifyContent: 'center' }}>
          <ScrollView
            style={{ flexGrow: 0 }}
            contentContainerStyle={{ paddingVertical: 2 }}
            showsVerticalScrollIndicator={false}
            bounces={false}
            testID="scripture-scroll"
          >
            <ScriptureCard s={verse} compact testID={`scripture-${verse.id}`} />
          </ScrollView>
        </FadeIn>

        {!hasNativeAndroidGuard() ? <T variant="small" style={{ textAlign: 'center', fontSize: 11.5 }}>{t('notEnforced')}</T> : null}
      </View>

      <View style={{ paddingHorizontal: 20, paddingTop: 6, paddingBottom: bottom + 12, gap: 8 }} testID="takeover-actions">
        <Btn label={t('enterPrayer')} onPress={begin} testID="begin-khushu" icon={<MaterialCommunityIcons name="lamp" size={18} color={c.primaryForeground} />} />

        <Pressable
          testID="hold-snooze"
          onPressIn={pressIn}
          onPressOut={pressOut}
          accessibilityRole="button"
          accessibilityLabel={holdText}
          accessibilityHint={t('holdSnooze')}
          accessibilityActions={[{ name: 'activate', label: t('snoozeWhy') }]}
          onAccessibilityAction={(e) => { if (e.nativeEvent.actionName === 'activate') { haptic.warn(); setReasonOpen(true); } }}
          style={[styles.hold, { borderColor: holding ? c.primary : c.border, backgroundColor: c.card }]}>
          <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: c.badgeGold, width: hold.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }) }]} />
          <MaterialCommunityIcons name="gesture-tap-hold" size={17} color={c.textSoft} />
          <T variant="small" color={c.foreground} style={{ fontFamily: F.medium, flexShrink: 1, textAlign: 'center' }}>{holdText}</T>
        </Pressable>
      </View>

      <Sheet visible={reasonOpen} onClose={() => setReasonOpen(false)} testID="reason-sheet">
        <T variant="title">{t('snoozeWhy')}</T>
        <T variant="small">{t('snoozeWhySub')}</T>
        {(['driving', 'meeting', 'scrolling'] as SnoozeReason[]).map((r) => (
          <Btn key={r} kind="outline" testID={`reason-${r}`} onPress={() => chooseReason(r)}
            label={t(r === 'driving' ? 'reasonDriving' : r === 'meeting' ? 'reasonMeeting' : 'reasonScrolling')} />
        ))}
        <Btn kind="ghost" label={t('neverMind')} onPress={() => { setReasonOpen(false); begin(); }} testID="reason-cancel" />
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  badge: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 },
  appChip: { alignSelf: 'center', maxWidth: '94%', borderWidth: StyleSheet.hairlineWidth, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 7, justifyContent: 'center', alignItems: 'center' },
  chips: { flexDirection: 'row', gap: 6 },
  durChip: { flex: 1, minHeight: 38, borderRadius: 999, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  hold: { minHeight: 50, borderRadius: 999, borderWidth: 1, overflow: 'hidden', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 16 },
});
