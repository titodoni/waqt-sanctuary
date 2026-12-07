import React, { useEffect, useRef, useState } from 'react';
import { Animated, Platform, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import Slider from '@react-native-community/slider';
import { Feather, MaterialCommunityIcons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { FocusSession, useApp } from '@/context/AppContext';
import { useColors } from '@/hooks/useColors';
import { useNow } from '@/hooks/usePrayerTimes';
import { useHeading } from '@/hooks/useHeading';
import { formatCountdown, qiblaBearing } from '@/lib/prayer';
import { SCRIPTURE } from '@/lib/i18n';
import { haptic } from '@/lib/haptics';
import { Btn, Card, F, FadeIn, ScriptureCard, Segmented, Sheet, T, useWebInsets } from '@/components/ui';

type Phase = 'focus' | 'cong' | 'place' | 'result';
type Outcome = 'recorded' | 'late' | 'already' | 'outside';

export default function FocusScreen() {
  const c = useColors();
  const { t, focus, settings, endFocus, logFocus, addRecord, hasRecord, addNote, isRTL } = useApp();
  const { top, bottom } = useWebInsets();
  const now = useNow(500);
  const [sess] = useState<FocusSession | null>(focus);
  const [phase, setPhase] = useState<Phase>('focus');
  const [tab, setTab] = useState<'timer' | 'qibla'>('timer');
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [cong, setCong] = useState<'solo' | 'jamaah' | null>(null);
  const [outcome, setOutcome] = useState<Outcome>('recorded');
  const [earned, setEarned] = useState(0);
  const [note, setNote] = useState('');
  const [noteSaved, setNoteSaved] = useState(false);
  const completedAtRef = useRef<number | null>(null);

  const complete = () => {
    if (!sess || completedAtRef.current) return;
    const at = Date.now();
    completedAtRef.current = at;
    logFocus(Math.max(0, (Math.min(at, sess.endsAt) - sess.startedAt) / 60000));
    endFocus();
    haptic.success();
    if (!sess.prayer || !sess.dayKey) { setOutcome('outside'); setPhase('result'); return; }
    if (hasRecord(`${sess.dayKey}:${sess.prayer}`)) { setOutcome('already'); setPhase('result'); return; }
    setPhase('cong');
  };

  useEffect(() => {
    if (phase === 'focus' && sess && now >= sess.endsAt) complete();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [now, phase, sess]);

  const finalize = (congregation: 'solo' | 'jamaah' | null, place: 'home' | 'masjid' | null) => {
    if (!sess?.prayer || !sess.dayKey || sess.windowStart == null || sess.windowEnd == null) return;
    const at = completedAtRef.current ?? Date.now();
    const onTime = at >= sess.windowStart && at < sess.windowEnd;
    let points = 0;
    if (onTime) {
      points = 10 * (congregation === 'jamaah' ? 2.7 : 1);
      if (settings.gender === 'brother' && place === 'masjid') points += 15;
      if (settings.gender === 'sister' && place === 'home') points += 15;
      points = Math.round(points * 10) / 10;
    }
    const ok = addRecord({ id: `${sess.dayKey}:${sess.prayer}`, dayKey: sess.dayKey, prayer: sess.prayer, completedAt: at, onTime, congregation, place, points });
    setEarned(ok ? points : 0);
    setOutcome(!ok ? 'already' : onTime ? 'recorded' : 'late');
    setPhase('result');
    haptic.success();
  };

  const exit = () => router.canGoBack() ? router.back() : router.replace('/');

  if (!sess) {
    return (
      <View style={[styles.center, { backgroundColor: c.background, paddingTop: top }]} testID="focus-empty">
        <MaterialCommunityIcons name="meditation" size={34} color={c.mutedForeground} />
        <T variant="title" style={{ textAlign: 'center' }}>{t('noSession')}</T>
        <T variant="small" style={{ textAlign: 'center' }}>{t('noSessionBody')}</T>
        <Btn label={t('back')} onPress={exit} testID="focus-back" style={{ alignSelf: 'stretch' }} />
      </View>
    );
  }

  const pName = sess.prayer ? (sess.jumuah ? t('jumuah') : t(sess.prayer)) : t('khushu');
  const total = sess.endsAt - sess.startedAt;
  const remain = Math.max(0, sess.endsAt - now);
  const frac = 1 - remain / total;

  return (
    <View style={{ flex: 1, backgroundColor: c.background }} testID="focus-screen">
      <ScrollView contentContainerStyle={{ paddingTop: top + 16, paddingBottom: bottom + 30, paddingHorizontal: 22, gap: 20 }} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        <View style={styles.topRow}>
          <T variant="label" color={c.primary}>{t('khushu')} · {pName}</T>
        </View>

        {phase === 'focus' ? (
          <>
            <Segmented testID="focus-mode" value={tab} onChange={setTab} options={[{ key: 'timer', label: t('timer') }, { key: 'qibla', label: t('qibla') }]} />
            {tab === 'timer' ? (
              <FadeIn style={{ alignItems: 'center', gap: 22 }}>
                <View style={{ width: 250, height: 250, alignItems: 'center', justifyContent: 'center' }}>
                  <Svg width={250} height={250} style={StyleSheet.absoluteFill}>
                    <Circle cx={125} cy={125} r={112} stroke={c.border} strokeWidth={2} fill="none" />
                    <Circle cx={125} cy={125} r={112} stroke={c.primary} strokeWidth={3} fill="none" strokeLinecap="round"
                      strokeDasharray={`${2 * Math.PI * 112}`} strokeDashoffset={2 * Math.PI * 112 * (1 - frac)} transform="rotate(-90 125 125)" />
                  </Svg>
                  <T variant="number" style={{ fontSize: 52, textAlign: 'center' }}>{formatCountdown(remain)}</T>
                  <T variant="label">{t('remaining')}</T>
                </View>
                <ScriptureCard s={SCRIPTURE.muminun1} testID="scripture-muminun" />
                <ScriptureCard s={SCRIPTURE.muslim482} testID="scripture-muslim482" />
              </FadeIn>
            ) : (
              <Qibla />
            )}
            <Btn kind="outline" label={t('finishEarly')} onPress={() => setConfirmOpen(true)} testID="finish-early" />
          </>
        ) : phase === 'cong' ? (
          <FadeIn style={{ gap: 14 }}>
            <T variant="display">{t('checkInTitle')}</T>
            <View style={styles.twoUp}>
              <ChoiceTile testID="checkin-solo" title={t('solo')} meta="x1.0" icon="account-outline" onPress={() => { setCong('solo'); setPhase('place'); }} />
              <ChoiceTile testID="checkin-jamaah" title={t('jamaah')} meta="x2.7" icon="account-group-outline" onPress={() => { setCong('jamaah'); setPhase('place'); }} />
            </View>
            <Btn kind="ghost" label={t('skip')} onPress={() => finalize(null, null)} testID="checkin-skip" />
            <T variant="small" style={{ textAlign: 'center' }}>{t('indexNote')}</T>
          </FadeIn>
        ) : phase === 'place' ? (
          <FadeIn style={{ gap: 14 }}>
            <T variant="display">{t('whereTitle')}</T>
            <View style={styles.twoUp}>
              <ChoiceTile testID="checkin-home" title={t('home')} meta={settings.gender === 'sister' ? '+15' : ''} icon="home-outline" onPress={() => finalize(cong, 'home')} />
              <ChoiceTile testID="checkin-masjid" title={t('masjid')} meta={settings.gender === 'brother' ? '+15' : ''} icon="mosque" onPress={() => finalize(cong, 'masjid')} />
            </View>
            <Btn kind="ghost" label={t('skip')} onPress={() => finalize(cong, null)} testID="place-skip" />
            <T variant="small" style={{ textAlign: 'center' }}>{t('indexNote')}</T>
          </FadeIn>
        ) : (
          <FadeIn style={{ gap: 16 }}>
            <View style={{ alignItems: 'center', gap: 10, paddingVertical: 12 }}>
              <View style={[styles.doneMark, { borderColor: c.primary, backgroundColor: c.primarySoft }]}>
                <Feather name={outcome === 'recorded' ? 'check' : 'feather'} size={28} color={c.primary} />
              </View>
              <T variant="title" style={{ textAlign: 'center' }}>
                {outcome === 'recorded' ? t('recorded') : outcome === 'late' ? t('recordedLate') : outcome === 'already' ? t('alreadyRecorded') : t('outsideWindow')}
              </T>
              {outcome === 'recorded' && earned > 0 ? <T variant="label" color={c.primary}>{t('indexEarned', { n: earned })}</T> : null}
              <T variant="small" style={{ textAlign: 'center' }}>{t('indexNote')}</T>
            </View>
            <Card style={{ gap: 10 }}>
              <T variant="label">{t('muhasabah')}</T>
              <TextInput
                testID="muhasabah-input"
                value={note}
                onChangeText={(v) => { setNote(v); setNoteSaved(false); }}
                placeholder={t('muhasabahPlaceholder')}
                placeholderTextColor={c.faint}
                multiline
                style={[styles.input, { color: c.foreground, borderColor: c.border, backgroundColor: c.background, fontFamily: isRTL ? F.arabic : F.body, textAlign: isRTL ? 'right' : 'left' }]}
              />
              {noteSaved ? <T variant="small" color={c.calm}>{t('savedPrivately')}</T> : (
                <Btn kind="ghost" label={t('save')} disabled={!note.trim()} onPress={() => { addNote(note.trim(), sess.prayer); setNoteSaved(true); haptic.success(); }} testID="muhasabah-save" />
              )}
            </Card>
            <Btn label={t('done')} onPress={exit} testID="checkin-done" />
          </FadeIn>
        )}
      </ScrollView>

      <Sheet visible={confirmOpen} onClose={() => setConfirmOpen(false)} testID="finish-sheet">
        <T variant="title">{t('finishEarlyQ')}</T>
        <T variant="small">{t('finishEarlyBody')}</T>
        <Btn label={t('yesFinish')} onPress={() => { setConfirmOpen(false); complete(); }} testID="finish-confirm" />
        <Btn kind="ghost" label={t('keepGoing')} onPress={() => setConfirmOpen(false)} testID="finish-cancel" />
      </Sheet>
    </View>
  );
}

function ChoiceTile({ title, meta, icon, onPress, testID }: { title: string; meta: string; icon: keyof typeof MaterialCommunityIcons.glyphMap; onPress: () => void; testID: string }) {
  const c = useColors();
  return (
    <Pressable testID={testID} onPress={() => { haptic.firm(); onPress(); }}
      style={({ pressed }) => [styles.tile, { backgroundColor: pressed ? c.primarySoft : c.card, borderColor: pressed ? c.primary : c.border, transform: [{ scale: pressed ? 0.97 : 1 }] }]}>
      <MaterialCommunityIcons name={icon} size={30} color={c.primary} />
      <T variant="title" style={{ textAlign: 'center' }}>{title}</T>
      {meta ? <T variant="label" color={c.primary} style={{ textAlign: 'center' }}>{meta}</T> : null}
    </Pressable>
  );
}

function Qibla() {
  const c = useColors();
  const { t, settings } = useApp();
  const bearing = qiblaBearing(settings.location.lat, settings.location.lng);
  const { source, heading, setManual } = useHeading(true);
  const rot = useRef(new Animated.Value(0)).current;
  const last = useRef(0);
  useEffect(() => {
    // unwrap to avoid spinning the long way round
    let target = -heading;
    while (target - last.current > 180) target -= 360;
    while (target - last.current < -180) target += 360;
    last.current = target;
    Animated.timing(rot, { toValue: target, duration: 160, useNativeDriver: Platform.OS !== 'web' }).start();
  }, [heading, rot]);
  const diff = Math.abs((((bearing - heading) % 360) + 540) % 360 - 180);
  const aligned = diff < 5;
  const alignedRef = useRef(false);
  useEffect(() => {
    if (aligned && !alignedRef.current) haptic.success();
    alignedRef.current = aligned;
  }, [aligned]);

  return (
    <FadeIn style={{ alignItems: 'center', gap: 16 }}>
      <View style={styles.compassWrap} testID="qibla-compass">
        <View style={[styles.pointer, { borderBottomColor: aligned ? c.primary : c.foreground }]} />
        <Animated.View style={[styles.dial, { borderColor: c.border, backgroundColor: c.card, transform: [{ rotate: rot.interpolate({ inputRange: [-360, 360], outputRange: ['-360deg', '360deg'] }) }] }]}>
          {['N', 'E', 'S', 'W'].map((d, i) => (
            <View key={d} style={[StyleSheet.absoluteFill, { alignItems: 'center', transform: [{ rotate: `${i * 90}deg` }] }]}>
              <T variant="label" color={d === 'N' ? c.destructive : c.mutedForeground} style={{ marginTop: 10, letterSpacing: 0 }}>{d}</T>
            </View>
          ))}
          <View style={[StyleSheet.absoluteFill, { alignItems: 'center', transform: [{ rotate: `${bearing}deg` }] }]}>
            <View style={[styles.kaaba, { backgroundColor: c.primary }]} />
            <View style={[styles.needle, { backgroundColor: c.primary }]} />
          </View>
        </Animated.View>
      </View>
      <T variant="title" style={{ textAlign: 'center' }}>{t('qiblaBearing', { d: Math.round(bearing) })}</T>
      <T variant="small" style={{ textAlign: 'center' }}>
        {t('heading', { d: Math.round(heading) })} · {source === 'sensor' ? t('sensorSource') : t('manualSource')}
      </T>
      <T variant="small" color={aligned ? c.primary : c.mutedForeground} style={{ textAlign: 'center', fontFamily: F.medium }}>
        {aligned ? t('aligned') : t('turnToward')}
      </T>
      {source === 'manual' ? (
        <View style={{ alignSelf: 'stretch', gap: 6 }}>
          <T variant="small">{t('sensorUnavailable')}</T>
          <Slider testID="heading-slider" minimumValue={0} maximumValue={359} step={1} value={heading} onValueChange={setManual}
            minimumTrackTintColor={c.primary} maximumTrackTintColor={c.border} thumbTintColor={c.primary} />
        </View>
      ) : null}
      <T variant="small" style={{ textAlign: 'center', fontSize: 11 }}>{t('compassDisclaimer')}</T>
    </FadeIn>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 30 },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  twoUp: { flexDirection: 'row', gap: 12 },
  tile: { flex: 1, borderWidth: 1, borderRadius: 22, paddingVertical: 26, alignItems: 'center', gap: 8 },
  doneMark: { width: 64, height: 64, borderRadius: 32, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  input: { minHeight: 80, borderWidth: 1, borderRadius: 14, padding: 12, fontSize: 15, textAlignVertical: 'top' },
  compassWrap: { width: 260, height: 274, alignItems: 'center', justifyContent: 'flex-end' },
  pointer: { position: 'absolute', top: 0, width: 0, height: 0, borderLeftWidth: 8, borderRightWidth: 8, borderBottomWidth: 12, borderLeftColor: 'transparent', borderRightColor: 'transparent' },
  dial: { width: 260, height: 260, borderRadius: 130, borderWidth: 1, direction: 'ltr' },
  kaaba: { width: 16, height: 16, borderRadius: 3, marginTop: 34 },
  needle: { width: 2, height: 80, opacity: 0.5 },
});
