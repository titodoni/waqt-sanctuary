import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, ScrollView, StyleSheet, TextInput, useWindowDimensions, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { Feather, MaterialCommunityIcons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { FocusSession, PrayerRecord, useApp } from '@/context/AppContext';
import { useColors } from '@/hooks/useColors';
import { useNow } from '@/hooks/usePrayerTimes';
import { formatCountdown } from '@/lib/prayer';
import { DHIKR, SCRIPTURE } from '@/lib/i18n';
import { useRotatingHadith, useRotatingVerse } from '@/lib/islamicContent';
import { haptic } from '@/lib/haptics';
import { Btn, Card, F, FadeIn, ND, ScriptureCard, Segmented, T, Tag, useWebInsets } from '@/components/ui';
import { Lamp, LampState } from '@/components/Lamp';
import { classifyTiming, scorePrayer, Timing } from '@/lib/state';
import { QiblaCompass } from '@/components/prayer';
import { KeyboardAwareScrollViewCompat } from '@/components/KeyboardAwareScrollViewCompat';

type Phase = 'focus' | 'checkin' | 'result';
type Cong = 'solo' | 'jamaah' | null;
type Place = 'home' | 'masjid' | null;

export default function FocusScreen() {
  const c = useColors();
  const { t, tp, focus, settings, endFocus, logFocus, saveRecord, getRecord, addNote, isRTL } = useApp();
  const { top, bottom } = useWebInsets();
  const { width, height } = useWindowDimensions();
  const focusVerse = useRotatingVerse(settings.lang, SCRIPTURE.muminun1);
  const focusHadith = useRotatingHadith(settings.lang, SCRIPTURE.muslim482);
  const now = useNow(500);
  const [sess] = useState<FocusSession | null>(focus);
  const [phase, setPhase] = useState<Phase>('focus');
  const [tab, setTab] = useState<'timer' | 'qibla'>('timer');
  const [verseOpen, setVerseOpen] = useState(false);
  const [scriptureTab, setScriptureTab] = useState<'verse' | 'hadith'>('verse');
  const [existing, setExisting] = useState<PrayerRecord | undefined>(undefined);
  const [cong, setCong] = useState<Cong>(null);
  const [place, setPlace] = useState<Place>(null);
  const [final, setFinal] = useState<{ onTime: boolean; firstCall: boolean; timing: Timing | 'prayed'; updated: boolean; points: number; delayMin: number | null } | null>(null);
  const [minutes, setMinutes] = useState(0);
  const [note, setNote] = useState('');
  const [noteSaved, setNoteSaved] = useState(false);
  const [howOpen, setHowOpen] = useState(false);
  const [dhikrOpen, setDhikrOpen] = useState(false);
  const [dhikrN, setDhikrN] = useState(0);
  const completedAtRef = useRef<number | null>(null);

  const complete = () => {
    if (!sess || completedAtRef.current) return;
    const at = Date.now();
    completedAtRef.current = at;
    const m = Math.max(0, (Math.min(at, sess.endsAt) - sess.startedAt) / 60000); // only elapsed time
    setMinutes(Math.round(m));
    logFocus(m, sess.startedAt);
    endFocus();
    haptic.success();
    if (!sess.prayer || !sess.dayKey) { setPhase('result'); return; }
    const rec = getRecord(`${sess.dayKey}:${sess.prayer}`);
    setExisting(rec);
    if (rec) { setCong(rec.congregation); setPlace(rec.place); }
    else if (sess.jumuah) { setCong('jamaah'); setPlace('masjid'); }
    else if (settings.gender === 'sister') { setCong('solo'); setPlace('home'); }
    else { setCong('solo'); setPlace(null); }
    setPhase('checkin');
  };

  useEffect(() => {
    if (phase === 'focus' && sess && now >= sess.endsAt) complete();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [now, phase, sess]);

  const finalize = () => {
    if (!sess?.prayer || !sess.dayKey || sess.windowStart == null || sess.windowEnd == null) return;
    const at = completedAtRef.current ?? Date.now();
    // Timing is classified once and stored. A re-check-in keeps the stored factor and only
    // re-scores congregation/place (upsertRecord ignores new timing fields).
    const fresh = classifyTiming({
      adhan: sess.windowStart, windowEnd: sess.windowEnd, startedAt: sess.startedAt,
      congregation: cong, place, jumuah: sess.jumuah || undefined,
    });
    const factor = existing ? (existing.timingFactor ?? (existing.onTime ? 1 : 0)) : fresh.timingFactor;
    const onTime = existing ? existing.onTime : fresh.timing !== 'late';
    const points = scorePrayer({ timingFactor: factor, congregation: cong, place, gender: settings.gender }).points;
    const res = saveRecord({
      id: `${sess.dayKey}:${sess.prayer}`, dayKey: sess.dayKey, prayer: sess.prayer, completedAt: at, onTime,
      congregation: cong, place, points, jumuah: sess.jumuah || undefined, startedAt: sess.startedAt,
      delayMin: fresh.delayMin, timing: fresh.timing, timingFactor: fresh.timingFactor, engineVersion: 2,
    });
    const firstCall = existing ? existing.timing === 'first' : fresh.timing === 'first';
    const timing: Timing | 'prayed' = (existing ? existing.timing : fresh.timing) ?? 'prayed';
    setFinal({ onTime, firstCall, timing, updated: res === 'updated', points: onTime ? points : 0, delayMin: existing ? (existing.delayMin ?? null) : fresh.delayMin });
    setPhase('result');
    haptic.success();
  };

  const exit = () => (router.canGoBack() ? router.back() : router.replace('/'));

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
  const ringSize = verseOpen
    ? Math.min(148, width - 170, Math.max(124, height * 0.19))
    : Math.min(240, width - 110, Math.max(170, height * 0.28));
  const scriptureLabels = settings.lang === 'ar'
    ? { verse: 'آية', hadith: 'حديث' }
    : settings.lang === 'en'
      ? { verse: 'Verse', hadith: 'Hadith' }
      : { verse: 'Ayat', hadith: 'Hadis' };

  const lampState: LampState = final?.timing === 'first' ? 'first' : final?.timing === 'onTime' ? 'near' : 'later';
  const lampKey = lampState === 'first' ? 'st2_legFirst' : lampState === 'near' ? 'st2_legNear' : 'st2_legLater';
  const resKey = lampState === 'first' ? 'resFirst' : lampState === 'near' ? 'resNear' : 'resLater';

  if (phase === 'focus') {
    return (
      <View style={{ flex: 1, backgroundColor: c.background, paddingTop: top + 10 }} testID="focus-screen">
        <View style={[styles.topRow, { paddingHorizontal: 20 }]}>
          <T variant="small" color={c.primary} style={{ fontFamily: F.medium }}>{t('khushu')} · {pName}</T>
          <Pressable onPress={exit} hitSlop={10} testID="focus-leave" accessibilityRole="button" style={styles.topLink}>
            <T variant="small">{t('leaveOpen')}</T>
          </Pressable>
        </View>
        <View style={{ paddingHorizontal: 20, paddingTop: 12 }}>
          <Segmented testID="focus-mode" value={tab} onChange={setTab} options={[{ key: 'timer', label: t('timer') }, { key: 'qibla', label: t('qibla') }]} />
        </View>
        <View style={{ flex: 1, paddingHorizontal: 20, paddingVertical: 12, justifyContent: verseOpen ? 'flex-start' : 'center', alignItems: 'center', gap: 12 }}>
          {tab === 'timer' ? (
            <FadeIn style={{ flex: verseOpen ? 1 : 0, alignItems: 'center', gap: 12, alignSelf: 'stretch' }}>
              <FocusRing size={ringSize} fraction={remain / total} label={formatCountdown(remain)} sub={t('remaining')} />
              <Pressable onPress={() => { haptic.tap(); setVerseOpen((v) => !v); }} testID="verse-toggle" style={styles.linkRow} accessibilityRole="button">
                <MaterialCommunityIcons name="book-open-variant" size={15} color={c.primary} />
                <T variant="small" color={c.primary} style={{ fontFamily: F.medium }}>{verseOpen ? t('hideVerse') : t('readMore')}</T>
              </Pressable>
              {verseOpen ? (
                <FadeIn style={{ flex: 1, minHeight: 0, alignSelf: 'stretch', gap: 8 }}>
                  <Segmented
                    testID="focus-scripture-tab"
                    value={scriptureTab}
                    onChange={setScriptureTab}
                    options={[
                      { key: 'verse', label: scriptureLabels.verse },
                      { key: 'hadith', label: scriptureLabels.hadith },
                    ]}
                  />
                  <ScrollView style={{ flex: 1 }} showsVerticalScrollIndicator={false} bounces={false}>
                    {scriptureTab === 'verse' ? (
                      <ScriptureCard s={focusVerse} compact testID="scripture-muminun" />
                    ) : (
                      <ScriptureCard s={focusHadith} compact testID="scripture-muslim482" />
                    )}
                  </ScrollView>
                </FadeIn>
              ) : null}
            </FadeIn>
          ) : (
            <FadeIn style={{ alignItems: 'center', gap: 10, alignSelf: 'stretch' }}>
              <View style={[styles.mini, { borderColor: c.border, backgroundColor: c.card }]} testID="qibla-mini-timer">
                <MaterialCommunityIcons name="timer-outline" size={14} color={c.primary} />
                <T variant="small" color={c.foreground} style={{ fontVariant: ['tabular-nums'], fontFamily: F.medium }}>{formatCountdown(remain)}</T>
              </View>
              <QiblaCompass size={Math.min(230, width - 120)} />
            </FadeIn>
          )}
        </View>
        <View style={[styles.footer, { paddingBottom: bottom + 14, borderTopColor: c.border, backgroundColor: c.background }]}>
          <Btn label={t('checkInCta')} onPress={complete} testID="finish-early" icon={<Feather name="check" size={18} color={c.primaryForeground} />} />
        </View>
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: c.background }} testID="focus-screen">
      <KeyboardAwareScrollViewCompat contentContainerStyle={{ paddingTop: top + 16, paddingBottom: bottom + 30, paddingHorizontal: 22, gap: 16 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        {phase === 'checkin' ? (
          <FadeIn style={{ gap: 16 }}>
            <View style={{ alignItems: 'center' }}><Lamp state="empty" size={52} /></View>
            <T variant="display" style={{ textAlign: 'center', fontSize: 28 }}>{t('withWhom')}</T>
            <T variant="small" style={{ textAlign: 'center' }}>{pName}</T>
            <View style={styles.choiceRow}>
              <ChoiceTile testID="checkin-solo" title={t('solo')} icon="account-outline" on={cong === 'solo'} onPress={() => setCong('solo')} />
              <ChoiceTile testID="checkin-jamaah" title={t('jamaah')} icon="account-group-outline" on={cong === 'jamaah'} onPress={() => setCong('jamaah')} />
            </View>
            <T variant="small" style={{ fontFamily: F.medium }}>{t('whereTitle')}</T>
            <View style={styles.choiceRow}>
              <ChoiceTile testID="checkin-home" title={t('home')} icon="home-outline" on={place === 'home'} onPress={() => setPlace(place === 'home' ? null : 'home')} />
              <ChoiceTile testID="checkin-masjid" title={t('masjid')} icon="mosque" on={place === 'masjid'} onPress={() => setPlace(place === 'masjid' ? null : 'masjid')} />
            </View>
            <Btn label={existing ? t('updateCheckIn') : t('saveCheckIn')} onPress={finalize} testID="checkin-save" />
            <T variant="small" style={{ textAlign: 'center' }}>{t('indexNote')}</T>
          </FadeIn>
        ) : (
          <FadeIn style={{ gap: 16 }}>
            <View style={{ alignItems: 'center', gap: 10, paddingTop: 12 }}>
              <Lamp state={final ? lampState : 'empty'} size={96} ignite delay={150} accessibilityLabel={final ? t(lampKey) : undefined} />
              <T variant="display" style={{ textAlign: 'center', fontSize: 28, marginTop: 14 }}>{final ? t('lampLit', { p: pName }) : t('khushu')}</T>
              {final ? <T style={{ textAlign: 'center' }} color={c.foreground}>{t(resKey)}</T> : null}
              {final && final.delayMin != null ? <T variant="small" color={c.mutedForeground} style={{ textAlign: 'center' }}>{tp('startedAfter', Math.round(final.delayMin), { m: Math.round(final.delayMin) })}</T> : null}
              {final?.updated ? <T variant="small" color={c.sage} style={{ textAlign: 'center' }}>{t('checkInUpdated')}</T> : null}
            </View>
            <View style={styles.summary} testID="checkin-summary">
              {minutes >= 1 ? <Tag label={t('focusEarned', { n: minutes })} tone="moon" icon="clock" /> : null}
              {final && cong === 'jamaah' ? <Tag label={t('jamaah')} tone="plain" icon="users" /> : null}
              {final && place === 'masjid' ? <Tag label={t('masjid')} tone="plain" icon="map-pin" /> : null}
              {final && place === 'home' ? <Tag label={t('home')} tone="plain" icon="home" /> : null}
            </View>
            {!final ? <T variant="small" style={{ textAlign: 'center' }}>{t('outsideWindow')}</T> : null}

            <Card style={{ gap: 12 }}>
              <Pressable onPress={() => { haptic.tap(); setDhikrOpen((v) => !v); }} style={styles.linkRow} testID="dhikr-toggle" accessibilityRole="button">
                <MaterialCommunityIcons name="moon-waning-crescent" size={16} color={c.primary} />
                <T style={{ flex: 1, fontFamily: F.medium }}>{t('dhikrOpen')}</T>
                <Feather name={dhikrOpen ? 'chevron-up' : 'chevron-down'} size={16} color={c.mutedForeground} />
              </Pressable>
              {dhikrOpen ? (
                dhikrN < 3 ? (
                  <Pressable testID="dhikr-tap" onPress={() => { haptic.soft(); setDhikrN((n) => n + 1); }} style={[styles.dhikr, { borderColor: c.border }]} accessibilityRole="button">
                    <T style={{ fontFamily: F.arabic, fontSize: 26, lineHeight: 48, textAlign: 'center', writingDirection: 'rtl' }}>{DHIKR.istighfar}</T>
                    <T variant="small" style={{ textAlign: 'center' }}>{t('dhikrTap')} · {t('dhikrCount', { n: dhikrN })}</T>
                  </Pressable>
                ) : (
                  <FadeIn style={[styles.dhikr, { borderColor: c.border }]}>
                    <T style={{ fontFamily: F.arabic, fontSize: 21, lineHeight: 42, textAlign: 'center', writingDirection: 'rtl' }}>{DHIKR.salam}</T>
                    {settings.lang !== 'ar' ? <T variant="small" style={{ textAlign: 'center', fontStyle: 'italic' }}>{t('dhikrMeaning')}</T> : null}
                    <T variant="small" color={c.primary} style={{ textAlign: 'center' }}>{DHIKR.source[settings.lang]}</T>
                  </FadeIn>
                )
              ) : null}
            </Card>

            {final ? (
              <Card style={{ gap: 12 }}>
                <Pressable onPress={() => { haptic.tap(); setHowOpen((v) => !v); }} testID="details-toggle" style={[styles.linkRow, { minHeight: 44 }]} accessibilityRole="button" accessibilityState={{ expanded: howOpen }}>
                  <MaterialCommunityIcons name="lamp" size={16} color={c.primary} />
                  <T style={{ flex: 1, fontFamily: F.medium }}>{t('st2_howQ')}</T>
                  <Feather name={howOpen ? 'chevron-up' : 'chevron-down'} size={16} color={c.mutedForeground} />
                </Pressable>
                {howOpen ? (
                  <FadeIn style={{ gap: 12 }}>
                    {([['clock-outline', 'st2_how1'], ['account-group-outline', 'st2_how2'], ['mosque', 'st2_how3']] as const).map(([ic, k]) => (
                      <View key={k} style={styles.how}>
                        <MaterialCommunityIcons name={ic} size={20} color={c.primary} />
                        <T variant="small" style={{ flex: 1 }}>{t(k)}</T>
                      </View>
                    ))}
                  </FadeIn>
                ) : null}
              </Card>
            ) : null}

            <Card style={{ gap: 10 }}>
              <T variant="small">{t('muhasabah')}</T>
              <TextInput
                testID="muhasabah-input"
                value={note}
                onChangeText={(v) => { setNote(v); setNoteSaved(false); }}
                placeholder={t('muhasabahPlaceholder')}
                placeholderTextColor={c.textSoft}
                multiline
                style={[styles.input, { color: c.foreground, borderColor: c.faint, backgroundColor: c.secondary, fontFamily: isRTL ? F.arabic : F.body, textAlign: isRTL ? 'right' : 'left' }]}
              />
              {noteSaved ? <T variant="small" color={c.sage}>{t('savedPrivately')}</T> : (
                <Btn kind="ghost" label={t('save')} disabled={!note.trim()} onPress={() => { addNote(note.trim(), sess.prayer); setNoteSaved(true); haptic.success(); }} testID="muhasabah-save" />
              )}
            </Card>
            <Btn label={t('done')} onPress={exit} testID="checkin-done" />
          </FadeIn>
        )}
      </KeyboardAwareScrollViewCompat>
    </View>
  );
}

function FocusRing({ size, fraction, label, sub }: { size: number; fraction: number; label: string; sub: string }) {
  const c = useColors();
  const r = size / 2 - 10;
  const circ = 2 * Math.PI * r;
  const f = Math.min(1, Math.max(0, fraction));
  const breathe = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(breathe, { toValue: 1, duration: 4000, easing: Easing.inOut(Easing.sin), useNativeDriver: ND }),
      Animated.timing(breathe, { toValue: 0, duration: 4000, easing: Easing.inOut(Easing.sin), useNativeDriver: ND }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [breathe]);
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }} accessibilityRole="timer" accessibilityLabel={`${label} ${sub}`}>
      <Animated.View style={{ position: 'absolute', width: size * 0.82, height: size * 0.82, borderRadius: size, backgroundColor: c.primary,
        opacity: breathe.interpolate({ inputRange: [0, 1], outputRange: [0.05, 0.13] }), transform: [{ scale: breathe.interpolate({ inputRange: [0, 1], outputRange: [0.88, 1.06] }) }] }} />
      <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={c.border} strokeWidth={2} fill="none" />
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={c.gold} strokeWidth={4} fill="none" strokeLinecap="round"
          strokeDasharray={`${circ}`} strokeDashoffset={circ * (1 - f)} transform={`rotate(-90 ${size / 2} ${size / 2})`} />
      </Svg>
      <View style={{ marginBottom: 6 }}><Lamp state="near" size={Math.round(size * 0.16)} /></View>
      <T variant="number" style={{ fontSize: Math.round(size * 0.19), lineHeight: Math.round(size * 0.24), textAlign: 'center' }}>{label}</T>
      <T variant="small" style={{ textAlign: 'center' }}>{sub}</T>
    </View>
  );
}

function ChoiceTile({ title, icon, on, onPress, testID }: { title: string; icon: keyof typeof MaterialCommunityIcons.glyphMap; on: boolean; onPress: () => void; testID: string }) {
  const c = useColors();
  return (
    <Pressable testID={testID} onPress={() => { haptic.tap(); onPress(); }} accessibilityRole="button" accessibilityState={{ selected: on }}
      style={({ pressed }) => [styles.tile, { backgroundColor: on ? c.primarySoft : c.card, borderColor: on ? c.primary : c.border, transform: [{ scale: pressed ? 0.97 : 1 }] }]}>
      <MaterialCommunityIcons name={icon} size={28} color={on ? c.primary : c.mutedForeground} />
      <T style={{ textAlign: 'center', fontFamily: F.medium }} color={on ? c.foreground : c.mutedForeground}>{title}</T>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 30 },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  topLink: { minHeight: 44, minWidth: 44, justifyContent: 'center', alignItems: 'center' },
  linkRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  mini: { flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: StyleSheet.hairlineWidth, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 },
  footer: { paddingHorizontal: 20, paddingTop: 12, borderTopWidth: StyleSheet.hairlineWidth },
  choiceRow: { flexDirection: 'row', gap: 12 },
  tile: { flex: 1, borderWidth: 1, borderRadius: 20, minHeight: 96, paddingVertical: 18, alignItems: 'center', justifyContent: 'center', gap: 8 },
  summary: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'center' },
  tag: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 7 },
  how: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  dhikr: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 16, padding: 16, gap: 6 },
  input: { position: 'relative', minHeight: 80, borderWidth: 1, borderRadius: 14, padding: 12, fontSize: 15, textAlignVertical: 'top' },
});
