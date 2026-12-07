import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { SnoozeReason, uid, useApp } from '@/context/AppContext';
import { useColors } from '@/hooks/useColors';
import { isFridayFor, usePrayerTimes } from '@/hooks/usePrayerTimes';
import { formatCountdown } from '@/lib/prayer';
import { SCRIPTURE } from '@/lib/i18n';
import { haptic } from '@/lib/haptics';
import { Btn, Chip, F, FadeIn, ScriptureCard, Sheet, Skeleton, T, useWebInsets } from '@/components/ui';
import { PRAYER_ICON } from '@/components/prayer';

const REGULAR = [5, 10, 15, 20, 30];
const JUMUAH = [15, 30, 45, 60];
const HOLD_MS = 5000;

export default function TakeoverScreen() {
  const c = useColors();
  const { mode } = useLocalSearchParams<{ mode?: string }>();
  const isAdhan = mode === 'adhan';
  const { t, settings, startFocus, addSnooze } = useApp();
  const { top, bottom } = useWebInsets();
  const { now, schedule, loading } = usePrayerTimes();

  const active = schedule?.active ?? null;
  const target = active ?? schedule?.upcoming ?? null;
  const jumuah = !!target && target.prayer === 'dhuhr' && isFridayFor(target, settings.fridayPreview) && settings.gender === 'brother';
  const options = jumuah ? JUMUAH : REGULAR;
  const [duration, setDuration] = useState<number>(jumuah ? 30 : 10);
  useEffect(() => { setDuration(jumuah ? 30 : 10); }, [jumuah]);

  const pName = target ? (jumuah ? t('jumuah') : t(target.prayer)) : '';

  // press-and-hold snooze
  const hold = useRef(new Animated.Value(0)).current;
  const [holding, setHolding] = useState(false);
  const [reasonOpen, setReasonOpen] = useState(false);
  const pressIn = () => {
    setHolding(true);
    haptic.soft();
    Animated.timing(hold, { toValue: 1, duration: HOLD_MS, easing: Easing.linear, useNativeDriver: false }).start(({ finished }) => {
      if (finished) {
        haptic.firm();
        setHolding(false);
        setReasonOpen(true);
        hold.setValue(0);
      }
    });
  };
  const pressOut = () => {
    hold.stopAnimation();
    setHolding(false);
    Animated.timing(hold, { toValue: 0, duration: 260, useNativeDriver: false }).start();
  };

  const chooseReason = (r: SnoozeReason) => {
    if (!target) return;
    addSnooze({ id: uid(), dayKey: target.dayKey, prayer: target.prayer, reason: r, at: Date.now(), until: Date.now() + 10 * 60000 });
    haptic.warn();
    setReasonOpen(false);
    router.back();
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

  const glow = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(glow, { toValue: 1, duration: 2600, useNativeDriver: true }),
      Animated.timing(glow, { toValue: 0, duration: 2600, useNativeDriver: true }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [glow]);

  const scripture = jumuah ? [SCRIPTURE.jumuah9] : [SCRIPTURE.nisa103, SCRIPTURE.bukhari527];

  return (
    <View style={{ flex: 1, backgroundColor: c.background }} testID="takeover-screen">
      <Animated.View pointerEvents="none" style={[styles.halo, { backgroundColor: c.primary, opacity: glow.interpolate({ inputRange: [0, 1], outputRange: [0.05, 0.13] }), transform: [{ scale: glow.interpolate({ inputRange: [0, 1], outputRange: [1, 1.15] }) }] }]} />
      <ScrollView contentContainerStyle={{ paddingTop: top + 16, paddingBottom: bottom + 24, paddingHorizontal: 22, gap: 20 }} showsVerticalScrollIndicator={false}>
        <View style={styles.topRow}>
          <View style={[styles.badge, { borderColor: isAdhan ? c.primary : c.border }]}>
            <T variant="label" color={isAdhan ? c.primary : c.mutedForeground} style={{ fontSize: 10 }}>{isAdhan ? t('adhanBadge') : t('prepBadge')}</T>
          </View>
          {!isAdhan ? (
            <Pressable testID="takeover-close" onPress={() => router.back()} hitSlop={10}>
              <T variant="small" color={c.mutedForeground}>{t('notNow')}</T>
            </Pressable>
          ) : null}
        </View>

        {loading ? (
          <Skeleton h={120} />
        ) : (
          <FadeIn style={{ alignItems: 'center', gap: 10, paddingVertical: 10 }}>
            {target ? <MaterialCommunityIcons name={PRAYER_ICON[target.prayer]} size={34} color={c.primary} /> : null}
            <T variant="display" style={{ textAlign: 'center', fontSize: 38, lineHeight: 50 }}>
              {target ? (active ? t('itsTime', { p: pName }) : t('prepareFor', { p: pName })) : t('noSession')}
            </T>
            {target ? (
              <T variant="small" style={{ textAlign: 'center', fontVariant: ['tabular-nums'] }}>
                {active ? `${t('closesIn', { p: pName })} ${formatCountdown(active.end - now)}` : `${t('beginsIn', { p: pName })} ${formatCountdown(target.start - now)}`}
              </T>
            ) : null}
          </FadeIn>
        )}

        <View style={{ gap: 12 }}>
          {scripture.map((s, i) => <FadeIn key={s.id} delay={150 + i * 120}><ScriptureCard s={s} testID={`scripture-${s.id}`} /></FadeIn>)}
        </View>

        {!active && !loading ? <T variant="small" color={c.calm} style={{ textAlign: 'center' }}>{t('noWindowNote')}</T> : null}

        <View style={{ gap: 10 }}>
          <T variant="label">{t('duration')}</T>
          <View style={styles.chips}>
            {options.map((m) => <Chip key={m} label={t('minutes', { n: m })} active={duration === m} onPress={() => setDuration(m)} testID={`duration-${m}`} />)}
          </View>
        </View>

        <Btn label={t('beginKhushu')} onPress={begin} testID="begin-khushu" />

        <Pressable testID="hold-snooze" onPressIn={pressIn} onPressOut={pressOut} style={[styles.hold, { borderColor: c.border, backgroundColor: c.card }]}>
          <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: c.primarySoft, width: hold.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }) }]} />
          <MaterialCommunityIcons name="gesture-tap-hold" size={18} color={c.mutedForeground} />
          <T variant="small" color={c.foreground} style={{ fontFamily: F.medium }}>{holding ? t('keepHolding') : t('holdSnooze')}</T>
        </Pressable>

        <T variant="small" style={{ textAlign: 'center', fontSize: 11 }}>{t('notEnforced')}</T>
      </ScrollView>

      <Sheet visible={reasonOpen} onClose={() => setReasonOpen(false)} testID="reason-sheet">
        <T variant="title">{t('snoozeWhy')}</T>
        <T variant="small">{t('snoozeWhySub')}</T>
        {(['driving', 'meeting', 'scrolling'] as SnoozeReason[]).map((r) => (
          <Btn key={r} kind="outline" testID={`reason-${r}`} onPress={() => chooseReason(r)}
            label={t(r === 'driving' ? 'reasonDriving' : r === 'meeting' ? 'reasonMeeting' : 'reasonScrolling')} />
        ))}
        <Btn kind="ghost" label={t('cancel')} onPress={() => setReasonOpen(false)} testID="reason-cancel" />
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  halo: { position: 'absolute', width: 520, height: 520, borderRadius: 260, top: -260, alignSelf: 'center' },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  badge: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  hold: { minHeight: 52, borderRadius: 999, borderWidth: 1, overflow: 'hidden', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
});
