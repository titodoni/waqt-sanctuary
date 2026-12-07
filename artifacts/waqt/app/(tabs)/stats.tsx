import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useApp } from '@/context/AppContext';
import { useColors } from '@/hooks/useColors';
import { useNow } from '@/hooks/usePrayerTimes';
import { computeStats, DayCell, sampleInput } from '@/lib/stats';
import { localDate, PRAYERS } from '@/lib/prayer';
import { haptic } from '@/lib/haptics';
import { Card, F, FadeIn, T, useWebInsets } from '@/components/ui';
import { PRAYER_ICON } from '@/components/prayer';

export default function StatsScreen() {
  const c = useColors();
  const { t, settings, updateSettings, records, rest, focusLog } = useApp();
  const { top, bottom } = useWebInsets();
  const now = useNow(60000);
  const sample = settings.statsMode === 'sample';
  const hour = Math.floor(now / 3600000);
  const [selKey, setSelKey] = useState<string | null>(null);

  const s = useMemo(() => {
    const input = sample ? sampleInput(hour * 3600000) : { records, rest, firstUseAt: settings.firstUseAt, focusLog };
    return computeStats(input, hour * 3600000);
  }, [sample, records, rest, focusLog, settings.firstUseAt, hour]);

  const sel: DayCell | undefined = s.grid.find((d) => d.key === selKey) ?? s.grid[s.grid.length - 1];

  const R = 62;
  const circ = 2 * Math.PI * R;
  const empty = !sample && !s.hasAny;
  const pct = Math.round(s.onTimePct * 1000) / 10;

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <ScrollView contentContainerStyle={{ paddingTop: top + 14, paddingBottom: bottom + 110, paddingHorizontal: 18, gap: 14 }} showsVerticalScrollIndicator={false}>
        <T variant="display" style={{ fontSize: 30 }}>{t('statsTitle')}</T>

        <View testID="stats-mode" style={[styles.slim, { borderColor: sample ? c.primary : c.border, backgroundColor: sample ? c.primarySoft : 'transparent' }]}>
          <MaterialCommunityIcons name={sample ? 'flask-outline' : 'lock-outline'} size={14} color={sample ? c.primary : c.mutedForeground} />
          <T variant="small" color={sample ? c.accentForeground : c.mutedForeground} style={{ flex: 1 }} numberOfLines={1}>
            {sample ? t('sampleBanner') : t('realData')}
          </T>
          <Pressable testID={sample ? 'stats-mode-real' : 'stats-mode-sample'} hitSlop={10} accessibilityRole="button"
            onPress={() => { haptic.tap(); setSelKey(null); updateSettings({ statsMode: sample ? 'real' : 'sample' }); }}>
            <T variant="small" color={c.primary} style={{ fontFamily: F.bold }}>{sample ? t('showMine') : t('showSample')}</T>
          </Pressable>
        </View>

        {empty ? (
          <FadeIn>
            <Card style={{ alignItems: 'center', gap: 10, paddingVertical: 26 }} testID="stats-fresh">
              <MaterialCommunityIcons name="lamp" size={30} color={c.primary} />
              <T variant="title" style={{ textAlign: 'center' }}>{t('freshTitle')}</T>
              <T variant="small" style={{ textAlign: 'center' }}>{t('freshBody')}</T>
            </Card>
          </FadeIn>
        ) : null}

        <FadeIn key={`grid-${settings.statsMode}`} delay={40}>
          <Card style={{ gap: 12 }} testID="sanctuary-grid">
            <T variant="small" color={c.foreground} style={{ fontFamily: F.medium }}>{t('sanctuary')}</T>
            <View style={styles.grid}>
              {s.grid.map((d) => {
                const a = d.onTime / 5;
                const on = sel?.key === d.key;
                return (
                  <Pressable key={d.key} testID={`cell-${d.key}`} onPress={() => { haptic.tap(); setSelKey(d.key); }}
                    accessibilityRole="button" accessibilityLabel={localDate(d.date, settings.lang)}
                    style={[styles.cell, {
                      backgroundColor: d.excused ? c.secondary : d.onTime ? c.primary : c.muted,
                      opacity: d.inactive ? 0.35 : d.excused ? 1 : d.onTime ? 0.3 + a * 0.7 : 1,
                      borderColor: on ? c.foreground : d.isToday ? c.primary : d.excused ? c.sage : 'transparent',
                      borderStyle: d.excused && !on ? 'dashed' : 'solid',
                    }]} />
                );
              })}
            </View>
            <View style={styles.legend}>
              <Legend color={c.muted} label={t('legendNone')} />
              <Legend color={c.secondary} border={c.sage} label={t('legendRest')} />
              <Legend color={c.primary} label={t('legendFull')} />
            </View>
            {sel ? (
              <View testID="day-detail" style={[styles.detail, { borderTopColor: c.border }]}>
                <T style={{ fontFamily: F.medium }}>{localDate(sel.date, settings.lang)}</T>
                {sel.inactive ? <T variant="small">{t('dayInactive')}</T> : sel.excused ? <T variant="small" color={c.sage}>{t('dayRest')}</T> : null}
                {!sel.inactive ? (
                  <View style={styles.detailRow}>
                    {PRAYERS.map((p) => {
                      const st = sel.prayers[p];
                      return (
                        <View key={p} style={styles.detailItem}>
                          <View style={[styles.detailDot, { backgroundColor: st === 'onTime' ? c.primary : st === 'late' ? c.faint : 'transparent', borderColor: st ? 'transparent' : c.border }]} />
                          <T variant="small" color={c.foreground} style={{ fontSize: 11, textAlign: 'center' }} numberOfLines={1}>{t(p)}</T>
                          <T variant="small" style={{ fontSize: 10, textAlign: 'center' }} numberOfLines={1}>{st === 'onTime' ? t('onTimeShort') : st === 'late' ? t('lateShort') : t('noneShort')}</T>
                        </View>
                      );
                    })}
                  </View>
                ) : null}
              </View>
            ) : null}
          </Card>
        </FadeIn>

        <FadeIn key={`ring-${settings.statsMode}`} delay={100}>
          <Card style={styles.ringCard} testID="ontime-ring">
            <View style={{ width: 144, height: 144, alignItems: 'center', justifyContent: 'center' }}>
              <Svg width={144} height={144} style={StyleSheet.absoluteFill}>
                <Circle cx={72} cy={72} r={R} stroke={c.border} strokeWidth={6} fill="none" />
                <Circle cx={72} cy={72} r={R} stroke={c.primary} strokeWidth={6} fill="none" strokeLinecap="round"
                  strokeDasharray={`${circ}`} strokeDashoffset={circ * (1 - s.onTimePct)} transform="rotate(-90 72 72)" />
              </Svg>
              <T variant="number" style={{ fontSize: 32, lineHeight: 38 }}>{pct}%</T>
              <T variant="small">{t('onTime')}</T>
            </View>
            <View style={{ flex: 1, gap: 12, minWidth: 130 }}>
              <View>
                <T variant="title">{t('streak', { n: s.streak })}</T>
                <T variant="small">{t('streakNote')}</T>
              </View>
              <T variant="small" color={c.foreground} style={{ fontVariant: ['tabular-nums'] }}>{s.onTimeCount} / {s.eligible}</T>
            </View>
          </Card>
        </FadeIn>

        <FadeIn delay={160}>
          <Card style={{ gap: 12 }} testID="strength-bars">
            <T variant="small" color={c.foreground} style={{ fontFamily: F.medium }}>{t('strength')}</T>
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

        <FadeIn delay={220}>
          <Card style={{ gap: 4 }} testID="reclaimed">
            <T variant="small" color={c.foreground} style={{ fontFamily: F.medium }}>{t('reclaimed')}</T>
            <T variant="number" style={{ fontSize: 36 }}>{s.reclaimedMin}<T variant="body" color={c.mutedForeground}> {t('minShort')}</T></T>
            <T variant="small">{t('reclaimedNote')}</T>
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
  slim: { flexDirection: 'row', gap: 8, alignItems: 'center', paddingHorizontal: 12, paddingVertical: 9, borderRadius: 12, borderWidth: StyleSheet.hairlineWidth },
  ringCard: { flexDirection: 'row', alignItems: 'center', gap: 16, flexWrap: 'wrap' },
  barRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  barTrack: { flex: 1, height: 6, borderRadius: 3, overflow: 'hidden' },
  barFill: { height: 6, borderRadius: 3 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 8, justifyContent: 'space-between' },
  cell: { width: '15.2%', aspectRatio: 1, borderRadius: 10, borderWidth: 1.5 },
  legend: { flexDirection: 'row', gap: 16, flexWrap: 'wrap' },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  legendSwatch: { width: 12, height: 12, borderRadius: 4, borderWidth: 1 },
  detail: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 12, gap: 8 },
  detailRow: { flexDirection: 'row', gap: 4 },
  detailItem: { flex: 1, alignItems: 'center', gap: 3 },
  detailDot: { width: 10, height: 10, borderRadius: 5, borderWidth: 1 },
});
