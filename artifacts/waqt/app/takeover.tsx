import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { SnoozeReason, uid, useApp } from '@/context/AppContext';
import { useColors } from '@/hooks/useColors';
import { isFridayFor, usePrayerTimes } from '@/hooks/usePrayerTimes';
import { formatCountdown } from '@/lib/prayer';
import { SCRIPTURE } from '@/lib/i18n';
import { haptic } from '@/lib/haptics';
import { hasNativeAndroidGuard } from '@/lib/nativeGuard';
import { Btn, Chip, F, FadeIn, ND, ScriptureCard, Sheet, Skeleton, T, useWebInsets } from '@/components/ui';
import { AmbientGlow, PRAYER_ICON, useSky } from '@/components/prayer';
import { BrandMark } from '@/components/brand/BrandMark';

const REGULAR = [5, 10, 15, 20, 30];
const JUMUAH = [15, 30, 45, 60];
const HOLD_MS = 5000;

function goHome() {
  if (router.canDismiss()) router.dismissAll();
  else router.replace('/');
}

export default function TakeoverScreen() {
  const c = useColors();
  const { t, settings, devTools, startFocus, addSnooze } = useApp();
  const { top, bottom } = useWebInsets();
  const { now, schedule, loading } = usePrayerTimes();

  const active = schedule?.active ?? null;
  const target = active ?? schedule?.upcoming ?? null;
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
    addSnooze({ id: uid(), dayKey: target.dayKey, prayer: target.prayer, reason: r, at: Date.now(), until: Date.now() + 10 * 60000 });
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

  const breathe = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(breathe, { toValue: 1, duration: 3200, easing: Easing.inOut(Easing.sin), useNativeDriver: ND }),
      Animated.timing(breathe, { toValue: 0, duration: 3200, easing: Easing.inOut(Easing.sin), useNativeDriver: ND }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [breathe]);

  const scripture = jumuah ? [SCRIPTURE.jumuah9] : [SCRIPTURE.nisa103, SCRIPTURE.bukhari527];
  const holdText = !holding ? t('holdSnooze') : phase === 0 ? t('holdP1') : phase === 1 ? t('holdP2') : t('holdP3');

  return (
    <View style={{ flex: 1, backgroundColor: c.background }} testID="takeover-screen">
      <AmbientGlow tint={sky} height={top + 360} />
      <ScrollView contentContainerStyle={{ paddingTop: top + 12, paddingBottom: bottom + 24, paddingHorizontal: 20, gap: 16 }} showsVerticalScrollIndicator={false}>
        <View style={styles.topRow}>
          <View style={[styles.badge, { borderColor: c.border }]}>
            <T variant="small" color={c.mutedForeground} style={{ fontSize: 11, fontFamily: F.medium }}>{t('prepBadge')}</T>
          </View>
          <Pressable testID="takeover-close" onPress={goHome} hitSlop={12} accessibilityRole="button">
            <T variant="small" color={c.mutedForeground}>{t('notNow')}</T>
          </Pressable>
        </View>

        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }} testID="takeover-brand">
          <BrandMark size="sm" />
          <Text style={{ fontFamily: F.displayBold, fontSize: 18, color: c.foreground, letterSpacing: -0.4, writingDirection: 'ltr' }}>waqt<Text style={{ color: c.primary }}>.</Text></Text>
        </View>

        {loading ? (
          <Skeleton h={110} />
        ) : (
          <FadeIn style={{ alignItems: 'center', gap: 6, paddingTop: 4 }}>
            <View style={{ width: 64, height: 64, alignItems: 'center', justifyContent: 'center' }}>
              <Animated.View style={[styles.halo, { backgroundColor: c.primary, opacity: breathe.interpolate({ inputRange: [0, 1], outputRange: [0.08, 0.2] }), transform: [{ scale: breathe.interpolate({ inputRange: [0, 1], outputRange: [0.85, 1.15] }) }] }]} />
              {target ? <MaterialCommunityIcons name={PRAYER_ICON[target.prayer]} size={30} color={c.primary} /> : <MaterialCommunityIcons name="moon-waning-crescent" size={30} color={c.primary} />}
            </View>
            <T variant="display" style={{ textAlign: 'center', fontSize: 32, lineHeight: 42 }}>
              {target ? (active ? t('itsTime', { p: pName }) : t('prepareFor', { p: pName })) : t('noSession')}
            </T>
            {target ? (
              <T variant="small" style={{ textAlign: 'center', fontVariant: ['tabular-nums'] }}>
                {active
                  ? `${active.prayer === 'fajr' ? t('shuruqIn') : t('closesIn', { p: pName })} ${formatCountdown(active.end - now)}`
                  : `${t('beginsIn', { p: pName })} ${formatCountdown(target.start - now)}`}
              </T>
            ) : null}
          </FadeIn>
        )}

        <View style={{ gap: 8 }}>
          <T variant="small">{t('duration')}</T>
          <View style={styles.chips}>
            {options.map((m) => <Chip key={m} label={t('minutes', { n: m })} active={duration === m} onPress={() => setDuration(m)} testID={`duration-${m}`} />)}
          </View>
        </View>

        <Btn label={t('enterPrayer')} onPress={begin} testID="begin-khushu" icon={<MaterialCommunityIcons name="lamp" size={18} color={c.primaryForeground} />} />

        <Pressable testID="hold-snooze" onPressIn={pressIn} onPressOut={pressOut} accessibilityRole="button" accessibilityHint={t('holdSnooze')}
          style={[styles.hold, { borderColor: holding ? c.primary : c.border, backgroundColor: c.card }]}>
          <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: c.primarySoft, width: hold.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }) }]} />
          <MaterialCommunityIcons name="gesture-tap-hold" size={17} color={c.mutedForeground} />
          <T variant="small" color={c.foreground} style={{ fontFamily: F.medium, flexShrink: 1, textAlign: 'center' }}>{holdText}</T>
        </Pressable>

        {!active && !loading ? <T variant="small" style={{ textAlign: 'center' }}>{t('noWindowNote')}</T> : null}

        <View style={{ gap: 12, marginTop: 4 }}>
          {scripture.map((s, i) => <FadeIn key={s.id} delay={200 + i * 140}><ScriptureCard s={s} testID={`scripture-${s.id}`} /></FadeIn>)}
        </View>

        {!hasNativeAndroidGuard() ? <T variant="small" style={{ textAlign: 'center', fontSize: 11 }}>{t('notEnforced')}</T> : null}
      </ScrollView>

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
  halo: { position: 'absolute', width: 64, height: 64, borderRadius: 32 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  hold: { minHeight: 52, borderRadius: 999, borderWidth: 1, overflow: 'hidden', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 16 },
});
