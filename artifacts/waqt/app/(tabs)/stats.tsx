import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Feather, MaterialCommunityIcons } from '@expo/vector-icons';
import { useApp } from '@/context/AppContext';
import { useColors } from '@/hooks/useColors';
import { useNow, usePrayerTimes } from '@/hooks/usePrayerTimes';
import { civilKey, DAY_MS, localDate, PRAYERS, PrayerKey } from '@/lib/prayer';
import { overlapsRest } from '@/lib/state';
import { hasNativeAndroidGuard, WaqtGuard } from '@/lib/nativeGuard';
import {
  buildWeek, dayRun, earnedMilestones, fajrAtCallRun, MILESTONE_IDS, MilestoneId, mergeEarned, nextDuePrayer,
  pickHero, pickNextStep, remindersAllOff, WeekCell, weekFacts, WeekDay,
} from '@/lib/timingStats';
import { haptic } from '@/lib/haptics';
import { Btn, F, FadeIn, SectionCard, T, dirProps, useWebInsets } from '@/components/ui';
import { Lamp, LampState } from '@/components/Lamp';
import { PRAYER_ICON } from '@/components/prayer';

const MILESTONE_KEY = 'waqt_milestones_v1';

/** Device-local date label for a civil key (no device-timezone shift). */
function weekdayName(key: string, lang: string, style: 'short' | 'long') {
  const loc = lang === 'ar' ? 'ar' : lang === 'id' ? 'id-ID' : lang === 'ms' ? 'ms-MY' : 'en-GB';
  const [y, m, d] = key.split('-').map(Number);
  try { return new Date(y, m - 1, d, 12).toLocaleDateString(loc, { weekday: style }); } catch { return key; }
}
function keyMs(key: string) {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d, 12).getTime();
}

/** Reports which of today's prayers have opened and which one is open or next, only when that changes. */
function ScheduleProbe({ todayKey, onChange }: { todayKey: string; onChange: (v: { started: PrayerKey[]; active: PrayerKey | null; upcoming: PrayerKey | null }) => void }) {
  const { schedule, now } = usePrayerTimes();
  const started = schedule ? schedule.windows.filter((w) => w.dayKey === todayKey && w.start <= now).map((w) => w.prayer) : [];
  const active = schedule?.active?.prayer ?? null;
  const upcoming = schedule?.upcoming?.prayer ?? null;
  const sig = `${started.join(',')}|${active}|${upcoming}`;
  const cb = useRef(onChange);
  cb.current = onChange;
  useEffect(() => { cb.current({ started, active, upcoming }); // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig]);
  return null;
}

const LampMemo = memo(Lamp);

export default function StatsScreen() {
  const c = useColors();
  const { t, tp, settings, records, rest, isRTL } = useApp();
  const lang = settings.lang;
  const { top, bottom } = useWebInsets();
  const now = useNow(60000);
  const todayKey = civilKey(now);

  const [sel, setSel] = useState<{ day: string; prayer: PrayerKey } | null>(null);
  const [howOpen, setHowOpen] = useState(false);
  const [today, setToday] = useState<{ started: PrayerKey[]; active: PrayerKey | null; upcoming: PrayerKey | null }>({ started: [], active: null, upcoming: null });
  const [remindersOff, setRemindersOff] = useState<boolean | null>(null);
  const [stored, setStored] = useState<Partial<Record<MilestoneId, string>> | null>(null);
  const chev = useRef(new Animated.Value(0)).current;

  // Rest days over the last ~13 months, by civil key.
  const restKeys = useMemo(() => {
    const set = new Set<string>();
    const [y, m, d] = todayKey.split('-').map(Number);
    for (let i = 0; i < 400; i++) {
      const dt = new Date(y, m - 1, d - i);
      const d0 = dt.getTime();
      if (overlapsRest(rest, d0, d0 + DAY_MS, now)) set.add(civilKey(d0 + 12 * 3600000));
    }
    return set;
  }, [rest, todayKey, now]);

  const week = useMemo(() => buildWeek(records, restKeys, todayKey), [records, restKeys, todayKey]);
  const facts = useMemo(() => weekFacts(week, records), [week, records]);
  const todayRow = week[week.length - 1];
  const restToday = restKeys.has(todayKey);
  const prayedToday = useMemo(() => new Set(records.filter((r) => r.dayKey === todayKey).map((r) => r.prayer)), [records, todayKey]);
  const hero = useMemo(() => pickHero({
    facts, restToday, prayedToday: prayedToday.size,
    fajrRun: fajrAtCallRun(records, restKeys, todayKey), dayRun: dayRun(records, restKeys, todayKey),
  }), [facts, restToday, prayedToday, records, restKeys, todayKey]);
  const nextPrayer = nextDuePrayer({ restToday, prayedToday, active: today.active, upcoming: today.upcoming });
  const anyRestThisWeek = week.some((d) => d.rest);
  const showTeach = hero.key === 'new' && !anyRestThisWeek;

  // Reminder state (native Android only). Unknown elsewhere: no reminder suggestion is made.
  const refreshReminders = useCallback(() => {
    if (!hasNativeAndroidGuard()) { setRemindersOff(null); return; }
    WaqtGuard.getReminderState().then((s) => setRemindersOff(remindersAllOff(s.enabled))).catch(() => setRemindersOff(null));
  }, []);
  useEffect(() => { refreshReminders(); }, [refreshReminders, now]);
  const turnOnReminders = useCallback(() => {
    Promise.all(PRAYERS.map((p) => WaqtGuard.setReminderEnabled(p, true))).then(refreshReminders).catch(refreshReminders);
  }, [refreshReminders]);

  const next = pickNextStep({ facts, restToday, remindersOff, isNew: records.length === 0 });

  // Milestones: computed from all history, with the first-earned day kept on this device.
  const computed = useMemo(() => earnedMilestones(records, restKeys), [records, restKeys]);
  useEffect(() => {
    let alive = true;
    if (records.length === 0) {
      // Nothing recorded (new or erased): drop any stored dates so nothing outlives the data.
      AsyncStorage.removeItem(MILESTONE_KEY).catch(() => {});
      setStored({});
      return;
    }
    AsyncStorage.getItem(MILESTONE_KEY).then((raw) => {
      let parsed: Partial<Record<MilestoneId, string>> = {};
      try { const o = raw ? JSON.parse(raw) : {}; if (o && typeof o === 'object') parsed = o; } catch { /* ignore */ }
      const { merged, changed } = mergeEarned(parsed, computed);
      if (changed) AsyncStorage.setItem(MILESTONE_KEY, JSON.stringify(merged)).catch(() => {});
      if (alive) setStored(merged);
    }).catch(() => { if (alive) setStored(computed); });
    return () => { alive = false; };
  }, [computed, records.length]);
  const earned = stored ? MILESTONE_IDS.filter((id) => stored[id]) : [];

  const toggleHow = () => {
    haptic.tap();
    Animated.timing(chev, { toValue: howOpen ? 0 : 1, duration: 250, easing: Easing.inOut(Easing.ease), useNativeDriver: false }).start();
    setHowOpen((v) => !v);
  };

  const labelFor = useCallback((day: WeekDay, cell: WeekCell) => {
    const P = t(cell.prayer);
    const D = day.isToday ? t('st2_today') : weekdayName(day.dayKey, lang, 'long');
    const vars = { P, D, m: cell.minutes ?? 0 };
    if (cell.state === 'rest') return t('st2_dRest', vars);
    if (cell.state === 'empty') return day.isToday && !today.started.includes(cell.prayer) ? t('st2_dNext', vars) : t('st2_dEmpty', vars);
    if (cell.retro) return t('st2_dLogged', vars);
    if (cell.minutes == null) return t('st2_dLegacy', vars);
    return cell.minutes === 0 ? t('st2_dZero', vars) : tp('st2_dFirst', cell.minutes, vars);
  }, [t, tp, lang, today.started]);

  const selDay = sel ? week.find((d) => d.dayKey === sel.day) : undefined;
  const selCell = sel && selDay ? selDay.cells.find((x) => x.prayer === sel.prayer) : undefined;
  const detail = selDay && selCell ? labelFor(selDay, selCell) : t('st2_tapHint');

  const heroText = hero.key === 'full' ? t('st2_heroFull', { c: hero.close ?? 0, t: hero.total ?? 0 })
    : hero.key === 'legacy' ? t('st2_heroLegacy', { t: hero.total ?? 0 })
    : hero.key === 'rest' ? t('st2_heroRest') : t('st2_heroNew');
  const cheerText = hero.cheer == null ? null
    : hero.cheer.key === 'fajr' ? tp('st2_cheerFajr', hero.cheer.n ?? 0, { n: hero.cheer.n ?? 0 })
    : hero.cheer.key === 'days' ? tp('st2_cheerDays', hero.cheer.n ?? 0, { n: hero.cheer.n ?? 0 })
    : hero.cheer.key === 'legacy' ? t('st2_cheerLegacy')
    : hero.cheer.key === 'rest' ? t('st2_cheerRest') : t('st2_cheerNew');

  const stateOf = (cell: WeekCell): LampState => cell.state;
  const cl = facts.closest;
  const closeLamp: LampState = cl ? (cl.minutes <= 5 ? 'first' : cl.minutes <= 30 ? 'near' : 'later') : 'empty';
  const rhythmName = facts.steady ? t(facts.steady.prayer) : '';
  const together = [
    { key: 'j', n: facts.jamaah, icon: 'users', label: t('st2_togJ') },
    { key: 'm', n: facts.masjid, icon: 'map-pin', label: t('st2_togM') },
    { key: 'h', n: facts.home, icon: 'home', label: t('st2_togH') },
  ].filter((x) => x.n > 0);

  const lh = isRTL ? 34 : 28;
  const fs = isRTL ? 21 : 22;

  return (
    <View {...({ dir: dirProps(isRTL).dir } as object)} style={[{ flex: 1, backgroundColor: c.background }, dirProps(isRTL).style]}>
      <ScheduleProbe todayKey={todayKey} onChange={setToday} />
      <ScrollView contentContainerStyle={{ paddingTop: top + 8, paddingBottom: bottom + 78, paddingHorizontal: 16, gap: 10 }} showsVerticalScrollIndicator={false} bounces={false}>
        <T variant="display" style={{ fontSize: 26, lineHeight: 32 }}>{t('st2_title')}</T>

        {/* 1. Hero */}
        <FadeIn delay={40}>
          <SectionCard tone="gold" testID="stats-hero" style={{ padding: 14, paddingBottom: 12, gap: 10 }}>
            <View accessibilityRole="summary" style={{ gap: 4 }}>
              <T variant="display" style={{ fontSize: fs, lineHeight: lh, letterSpacing: isRTL ? 0 : -0.3 }}>{heroText}</T>
              {cheerText ? <T variant="small" style={{ fontSize: 13 }}>{cheerText}</T> : null}
            </View>
            <View style={styles.heroLamps}>
              {todayRow.cells.map((cell, i) => (
                <View key={cell.prayer} style={styles.heroLamp}>
                  <View style={styles.heroLampBox}>
                    <LampMemo state={stateOf(cell)} size={36} ignite delay={(i + 3) * 70} next={nextPrayer === cell.prayer} accessibilityLabel={labelFor(todayRow, cell)} />
                  </View>
                  <T variant="small" numberOfLines={1} style={{ fontSize: 11.5, textAlign: 'center' }}>{t(cell.prayer)}</T>
                </View>
              ))}
            </View>
          </SectionCard>
        </FadeIn>

        {/* 2. This week, or how lamps light for a new user */}
        <FadeIn delay={100}>
          {showTeach ? (
            <SectionCard icon="calendar" tone="plain" title={t('st2_teachTitle')} testID="stats-teach">
              <View style={{ gap: 10 }}>
                {([['first', 'st2_legFirst'], ['near', 'st2_legNear'], ['later', 'st2_legLater']] as const).map(([st, k]) => (
                  <View key={st} style={styles.legendRow}>
                    <View style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}><Lamp state={st} size={34} /></View>
                    <T style={{ flex: 1 }}>{t(k)}</T>
                  </View>
                ))}
              </View>
            </SectionCard>
          ) : (
            <SectionCard icon="calendar" tone="plain" title={t('st2_week')} testID="stats-week">
              <View accessibilityLabel={t('st2_week')} style={{ gap: 2 }}>
                <View style={styles.gridRow}>
                  <View style={styles.dayCol} />
                  {PRAYERS.map((p) => (
                    <View key={p} style={styles.gridHead}>
                      <MaterialCommunityIcons name={PRAYER_ICON[p]} size={16} color={c.textSoft} />
                    </View>
                  ))}
                </View>
                {week.map((day) => (
                  <View key={day.dayKey} style={styles.gridRow}>
                    <View style={styles.dayCol}>
                      <T variant="small" numberOfLines={1} style={{ fontSize: 12.5, fontFamily: day.isToday ? F.bold : undefined }} color={day.isToday ? c.foreground : c.textSoft}>
                        {day.isToday ? t('st2_today') : weekdayName(day.dayKey, lang, 'short')}
                      </T>
                    </View>
                    {day.cells.map((cell) => {
                      const on = sel?.day === day.dayKey && sel.prayer === cell.prayer;
                      return (
                        <Pressable
                          key={cell.prayer}
                          testID={`lamp-${day.dayKey}-${cell.prayer}`}
                          accessibilityRole="button"
                          accessibilityLabel={labelFor(day, cell)}
                          onPress={() => { haptic.tap(); setSel({ day: day.dayKey, prayer: cell.prayer }); }}
                          style={[styles.gridCell, on && { borderColor: c.primary, backgroundColor: c.badgeGold }]}
                        >
                          <LampMemo state={stateOf(cell)} size={28} ignite delay={(week.indexOf(day) * 2 + PRAYERS.indexOf(cell.prayer) + 3) * 70} />
                        </Pressable>
                      );
                    })}
                  </View>
                ))}
              </View>
              <View style={styles.legend}>
                {([['first', 'st2_legFirst'], ['near', 'st2_legNear'], ['later', 'st2_legLater']] as const).map(([st, k]) => (
                  <View key={st} style={styles.legendItem}>
                    <Lamp state={st} size={20} />
                    <T variant="small" style={{ fontSize: 12.5 }}>{t(k)}</T>
                  </View>
                ))}
                {anyRestThisWeek ? (
                  <View style={styles.legendItem}>
                    <Lamp state="rest" size={20} />
                    <T variant="small" style={{ fontSize: 12.5 }}>{t('st2_legRest')}</T>
                  </View>
                ) : null}
              </View>
              <View accessibilityLiveRegion="polite" style={[styles.detail, { borderTopColor: c.border }]}>
                <T variant="small" color={sel ? c.foreground : c.textSoft}>{detail}</T>
              </View>
            </SectionCard>
          )}
        </FadeIn>

        {/* 3. Closest to the call */}
        {cl ? (
          <FadeIn delay={160}>
            <SectionCard icon="clock" tone="gold" title={t('st2_closeTitle')} testID="stats-closest">
              <View style={styles.legendRow}>
                <View style={{ width: 64, height: 64, alignItems: 'center', justifyContent: 'center' }}><Lamp state={closeLamp} size={54} /></View>
                <View style={{ flex: 1, gap: 2 }}>
                  <T style={{ fontFamily: isRTL ? F.arabicBold : F.bold }}>{t(cl.prayer)}</T>
                  <T variant="small">
                    {cl.minutes === 0
                      ? t('st2_closeSubZero', { D: weekdayName(cl.dayKey, lang, 'long') })
                      : tp('st2_closeSub', cl.minutes, { m: cl.minutes, D: weekdayName(cl.dayKey, lang, 'long') })}
                  </T>
                </View>
              </View>
            </SectionCard>
          </FadeIn>
        ) : null}

        {/* 4. Together and place */}
        {facts.hasTogether && together.length > 0 ? (
          <FadeIn delay={200}>
            <SectionCard icon="users" tone="sage" title={t('st2_togTitle')} testID="stats-together">
              <View style={styles.chips}>
                {together.map((x) => (
                  <View key={x.key} style={[styles.tchip, { backgroundColor: c.badgeSage }]}>
                    <Feather name={x.icon as never} size={16} color={c.sage} />
                    <T variant="small" color={c.foreground} style={{ fontSize: 13.5 }}>
                      <T variant="small" color={c.foreground} style={{ fontFamily: F.bold, fontSize: 13.5 }}>{x.n}</T> {x.label}
                    </T>
                  </View>
                ))}
              </View>
              <T variant="small">{t('st2_togNote')}</T>
            </SectionCard>
          </FadeIn>
        ) : null}

        {/* 5. Rhythm: only with 3 real at-the-call records for one prayer */}
        {facts.steady ? (
          <FadeIn delay={240}>
            <SectionCard icon="sunrise" tone="moon" title={t('st2_rhyTitle')} testID="stats-rhythm">
              <T>{t('st2_rhy', { P: rhythmName, n: facts.steady.n })}</T>
            </SectionCard>
          </FadeIn>
        ) : null}

        {/* 6. A gentle next step */}
        {next ? (
          <FadeIn delay={280}>
            <SectionCard icon="bell" tone="amber" title={t('st2_nextTitle')} testID="stats-next">
              <T>
                {next.id === 'rem' ? t('st2_nextRem', { P: t(next.prayer) }) : next.id === 'remNew' ? t('st2_nextRemNew') : t('st2_nextLegacy')}
              </T>
              {next.id !== 'legacy' ? (
                <Btn label={t('st2_remBtn')} onPress={turnOnReminders} testID="stats-reminders-on"
                  icon={<Feather name="bell" size={18} color={c.primaryForeground} />} style={{ minHeight: 44, alignSelf: 'flex-start' }} />
              ) : null}
            </SectionCard>
          </FadeIn>
        ) : null}

        {/* 7. Little milestones: earned only */}
        {earned.length > 0 && stored ? (
          <FadeIn delay={320}>
            <SectionCard icon="award" tone="plain" title={t('st2_milesTitle')} testID="stats-milestones">
              <T variant="small">{t('st2_milesNote')}</T>
              <View style={{ gap: 10 }}>
                {earned.map((id) => (
                  <View key={id} style={styles.legendRow}>
                    <View style={[styles.mBadge, { backgroundColor: c.badgeGold }]}><Feather name="award" size={18} color={c.gold} /></View>
                    <View style={{ flex: 1 }}>
                      <T style={{ fontFamily: isRTL ? F.arabicBold : F.medium }}>{t(id === 'first' ? 'st2_mFirst' : id === 'days7' ? 'st2_mDays7' : 'st2_mFajr3')}</T>
                      <T variant="small">{t('st2_earned', { d: localDate(keyMs(stored[id] as string), lang) })}</T>
                    </View>
                  </View>
                ))}
              </View>
            </SectionCard>
          </FadeIn>
        ) : null}

        {/* 8. How is this counted? */}
        <FadeIn delay={360}>
          <View style={[styles.how, { borderColor: c.border, backgroundColor: c.card }]}>
            <Pressable
              testID="stats-how"
              onPress={toggleHow}
              accessibilityRole="button"
              accessibilityState={{ expanded: howOpen }}
              style={styles.howHead}
            >
              <Feather name="help-circle" size={18} color={c.textSoft} />
              <T style={{ flex: 1 }}>{t('st2_howQ')}</T>
              <Animated.View style={{ transform: [{ rotate: chev.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '180deg'] }) }] }}>
                <Feather name="chevron-down" size={20} color={c.textSoft} />
              </Animated.View>
            </Pressable>
            {howOpen ? (
              <View style={{ gap: 12, paddingHorizontal: 16, paddingBottom: 16 }}>
                {([['clock', 'st2_how1'], ['users', 'st2_how2'], ['map-pin', 'st2_how3']] as const).map(([icon, k]) => (
                  <View key={k} style={styles.legendRow}>
                    <Feather name={icon} size={18} color={c.primaryText} />
                    <T variant="small" style={{ flex: 1, fontSize: 14 }}>{t(k)}</T>
                  </View>
                ))}
              </View>
            ) : null}
          </View>
        </FadeIn>

        <View style={styles.privacyFooter} testID="stats-local-note">
          <Feather name="lock" size={12} color={c.textSoft} />
          <T variant="small" style={{ fontSize: 12.5 }}>{t('st2_foot')}</T>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  heroLamps: { flexDirection: 'row', justifyContent: 'space-between' },
  heroLamp: { flex: 1, alignItems: 'center', gap: 4 },
  heroLampBox: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  gridRow: { flexDirection: 'row', alignItems: 'center' },
  dayCol: { width: 48, justifyContent: 'center' },
  gridHead: { flex: 1, alignItems: 'center', paddingBottom: 2 },
  gridCell: { flex: 1, minHeight: 36, alignItems: 'center', justifyContent: 'center', borderRadius: 10, borderWidth: 1.5, borderColor: 'transparent' },
  legend: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 14, rowGap: 4, paddingTop: 2 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  legendRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  detail: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 12, minHeight: 44, justifyContent: 'center' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tchip: { minHeight: 36, borderRadius: 999, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 8 },
  mBadge: { width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  how: { borderRadius: 18, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  howHead: { minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16 },
  privacyFooter: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingTop: 4 },
});
