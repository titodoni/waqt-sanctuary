import React, { useMemo } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useApp } from '@/context/AppContext';
import { useColors } from '@/hooks/useColors';
import { useNow } from '@/hooks/usePrayerTimes';
import { computeStats, sampleInput } from '@/lib/stats';
import { PRAYERS } from '@/lib/prayer';
import { Card, F, FadeIn, Segmented, T, useWebInsets } from '@/components/ui';
import { PRAYER_ICON } from '@/components/prayer';

export default function StatsScreen() {
  const c = useColors();
  const { t, settings, updateSettings, records, rest, focusLog } = useApp();
  const { top, bottom } = useWebInsets();
  const now = useNow(60000);
  const sample = settings.statsMode === 'sample';
  const day = Math.floor(now / 3600000);

  const s = useMemo(() => {
    const input = sample ? sampleInput(day * 3600000) : { records, rest, firstUseAt: settings.firstUseAt, focusLog };
    return computeStats(input, day * 3600000);
  }, [sample, records, rest, focusLog, settings.firstUseAt, day]);

  const R = 74;
  const circ = 2 * Math.PI * R;
  const empty = !sample && !s.hasAny;

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <ScrollView contentContainerStyle={{ paddingTop: top + 14, paddingBottom: bottom + 110, paddingHorizontal: 20, gap: 16 }} showsVerticalScrollIndicator={false}>
        <T variant="display" style={{ fontSize: 30 }}>{t('statsTitle')}</T>
        <Segmented testID="stats-mode" value={settings.statsMode} onChange={(v) => updateSettings({ statsMode: v })}
          options={[{ key: 'real', label: t('realData') }, { key: 'sample', label: t('sampleData') }]} />
        {sample ? (
          <View testID="sample-banner" style={[styles.banner, { borderColor: c.primary, backgroundColor: c.primarySoft }]}>
            <MaterialCommunityIcons name="flask-outline" size={16} color={c.primary} />
            <T variant="small" color={c.accentForeground} style={{ flex: 1 }}>{t('sampleBanner')}</T>
          </View>
        ) : null}

        {empty ? (
          <FadeIn>
            <Card style={{ alignItems: 'center', gap: 10, paddingVertical: 28 }} testID="stats-fresh">
              <View style={[styles.glow, { backgroundColor: c.primarySoft }]}>
                <View style={[styles.glowCore, { backgroundColor: c.primary }]} />
              </View>
              <T variant="title" style={{ textAlign: 'center' }}>{t('freshTitle')}</T>
              <T variant="small" style={{ textAlign: 'center' }}>{t('freshBody')}</T>
            </Card>
          </FadeIn>
        ) : null}

        <FadeIn key={settings.statsMode} delay={60}>
          <Card style={styles.ringCard} testID="ontime-ring">
            <View style={{ width: 170, height: 170, alignItems: 'center', justifyContent: 'center' }}>
              <Svg width={170} height={170} style={StyleSheet.absoluteFill}>
                <Circle cx={85} cy={85} r={R} stroke={c.border} strokeWidth={8} fill="none" />
                <Circle cx={85} cy={85} r={R} stroke={c.primary} strokeWidth={8} fill="none" strokeLinecap="round"
                  strokeDasharray={`${circ}`} strokeDashoffset={circ * (1 - s.onTimePct)} transform="rotate(-90 85 85)" />
              </Svg>
              <T variant="number" style={{ fontSize: 40 }}>{Math.round(s.onTimePct * 1000) / 10}%</T>
              <T variant="label">{t('onTime')}</T>
            </View>
            <View style={{ flex: 1, gap: 14, minWidth: 120 }}>
              <View>
                <T variant="title">{t('streak', { n: s.streak })}</T>
                <T variant="small">{t('streakNote')}</T>
              </View>
              <View>
                <T variant="title">{s.onTimeCount}<T variant="small"> / {s.eligible}</T></T>
                <T variant="small">{s.indexTotal} {t('indexTotal')}</T>
              </View>
            </View>
          </Card>
        </FadeIn>

        <FadeIn delay={120}>
          <Card style={{ gap: 14 }} testID="strength-bars">
            <T variant="label">{t('strength')}</T>
            {PRAYERS.map((p) => (
              <View key={p} style={styles.barRow}>
                <MaterialCommunityIcons name={PRAYER_ICON[p]} size={16} color={c.mutedForeground} />
                <T variant="small" color={c.foreground} style={{ width: 66 }}>{t(p)}</T>
                <View style={[styles.barTrack, { backgroundColor: c.muted }]}>
                  <View style={[styles.barFill, { backgroundColor: c.primary, width: `${Math.round(s.perPrayer[p] * 100)}%` }]} />
                </View>
                <T variant="small" style={{ width: 40, textAlign: 'right', fontVariant: ['tabular-nums'] }}>{Math.round(s.perPrayer[p] * 100)}%</T>
              </View>
            ))}
          </Card>
        </FadeIn>

        <FadeIn delay={180}>
          <Card style={{ gap: 6 }} testID="reclaimed">
            <T variant="label">{t('reclaimed')}</T>
            <T variant="number">{s.reclaimedMin}<T variant="body" color={c.mutedForeground}> {t('minShort')}</T></T>
            <T variant="small">{t('reclaimedNote')}</T>
          </Card>
        </FadeIn>

        <FadeIn delay={240}>
          <Card style={{ gap: 14 }} testID="sanctuary-grid">
            <T variant="label">{t('sanctuary')}</T>
            <View style={styles.grid}>
              {s.grid.map((d) => {
                const a = d.onTime / 5;
                return (
                  <View key={d.key} testID={`cell-${d.key}`} style={[styles.cell, {
                    backgroundColor: d.excused ? c.secondary : d.onTime ? c.primary : c.muted,
                    opacity: d.inactive ? 0.35 : d.excused ? 1 : d.onTime ? 0.3 + a * 0.7 : 1,
                    borderColor: d.isToday ? c.foreground : d.excused ? c.calm : 'transparent',
                    borderStyle: d.excused ? 'dashed' : 'solid',
                  }]} />
                );
              })}
            </View>
            <View style={styles.legend}>
              <Legend color={c.muted} label={t('legendNone')} />
              <Legend color={c.secondary} border={c.calm} label={t('legendRest')} />
              <Legend color={c.primary} label={t('legendFull')} />
            </View>
          </Card>
        </FadeIn>
      </ScrollView>
    </View>
  );
}

function Legend({ color, label, border }: { color: string; label: string; border?: string }) {
  return (
    <View style={styles.legendItem}>
      <View style={[styles.legendSwatch, { backgroundColor: color, borderColor: border ?? 'transparent', borderStyle: border ? 'dashed' : 'solid' }]} />
      <T variant="small" style={{ fontFamily: F.medium, fontSize: 11 }}>{label}</T>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: { flexDirection: 'row', gap: 8, alignItems: 'center', padding: 12, borderRadius: 14, borderWidth: 1 },
  glow: { width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center' },
  glowCore: { width: 14, height: 14, borderRadius: 7 },
  ringCard: { flexDirection: 'row', alignItems: 'center', gap: 18, flexWrap: 'wrap' },
  barRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  barTrack: { flex: 1, height: 8, borderRadius: 4, overflow: 'hidden' },
  barFill: { height: 8, borderRadius: 4 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'space-between' },
  cell: { width: '14.5%', aspectRatio: 1, borderRadius: 10, borderWidth: 1.5 },
  legend: { flexDirection: 'row', gap: 16, flexWrap: 'wrap' },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  legendSwatch: { width: 12, height: 12, borderRadius: 4, borderWidth: 1 },
});
