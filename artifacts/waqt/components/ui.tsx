import React, { useEffect, useRef } from 'react';
import {
  Animated, Linking, Modal, Platform, Pressable, ScrollView, StyleProp, StyleSheet, Switch, Text, TextStyle, useWindowDimensions, View, ViewStyle,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Feather, MaterialCommunityIcons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useColors } from '@/hooks/useColors';
import { useApp } from '@/context/AppContext';
import { haptic } from '@/lib/haptics';
import { Scripture } from '@/lib/i18n';
import { scriptureLines } from '@/lib/scripture';

export const F = {
  display: 'Fraunces_400Regular',
  displayBold: 'Fraunces_600SemiBold',
  body: 'DMSans_400Regular',
  medium: 'DMSans_500Medium',
  bold: 'DMSans_700Bold',
  arabic: 'NotoNaskhArabic_400Regular',
  arabicBold: 'NotoNaskhArabic_600SemiBold',
};

/** Native driver only where supported; web falls back to JS animation without warnings. */
export const ND = Platform.OS !== 'web';

/** Direction: native uses style.direction, web uses the dir attribute (style direction is invalid there). */
export function dirProps(isRTL: boolean): { style?: ViewStyle; dir?: 'rtl' | 'ltr' } {
  return Platform.OS === 'web' ? { dir: isRTL ? 'rtl' : 'ltr' } : { style: { direction: isRTL ? 'rtl' : 'ltr' } };
}

type Variant = 'display' | 'title' | 'body' | 'small' | 'label' | 'number';

export function T({
  children, variant = 'body', color, style, numberOfLines, ellipsizeMode,
}: { children: React.ReactNode; variant?: Variant; color?: string; style?: StyleProp<TextStyle>; numberOfLines?: number; ellipsizeMode?: 'tail' | 'head' | 'middle' | 'clip' }) {
  const c = useColors();
  const { isRTL } = useApp();
  const base: TextStyle = {
    display: { fontFamily: isRTL ? F.arabicBold : F.display, fontSize: 34, lineHeight: isRTL ? 52 : 40, letterSpacing: isRTL ? 0 : -0.6 },
    title: { fontFamily: isRTL ? F.arabicBold : F.displayBold, fontSize: 20, lineHeight: isRTL ? 32 : 26 },
    body: { fontFamily: isRTL ? F.arabic : F.body, fontSize: 15, lineHeight: isRTL ? 26 : 22 },
    small: { fontFamily: isRTL ? F.arabic : F.body, fontSize: 12.5, lineHeight: isRTL ? 22 : 18 },
    label: { fontFamily: isRTL ? F.arabicBold : F.medium, fontSize: 11.5, letterSpacing: isRTL ? 0 : 1.4, textTransform: isRTL ? 'none' : 'uppercase' },
    number: { fontFamily: F.display, fontSize: 44, letterSpacing: -1.2, fontVariant: ['tabular-nums'] },
  }[variant] as TextStyle;
  const defColor = variant === 'label' || variant === 'small' ? c.textSoft : c.foreground;
  return (
    <Text numberOfLines={numberOfLines} ellipsizeMode={ellipsizeMode} style={[base, { color: color ?? defColor, writingDirection: isRTL ? 'rtl' : 'ltr', textAlign: isRTL ? 'right' : 'left' }, style]}>
      {children}
    </Text>
  );
}

export function useWebInsets() {
  const insets = useSafeAreaInsets();
  const web = Platform.OS === 'web';
  return { top: web ? 67 : insets.top, bottom: web ? 34 : insets.bottom };
}

export function Card({ children, style, onPress, testID, tone = 'card' }: {
  children: React.ReactNode; style?: StyleProp<ViewStyle>; onPress?: () => void; testID?: string; tone?: 'card' | 'soft';
}) {
  const c = useColors();
  const bg = tone === 'soft' ? c.primarySoft : c.card;
  const s = [{ backgroundColor: bg, borderRadius: c.radius, borderWidth: StyleSheet.hairlineWidth, borderColor: c.border, padding: 18 }, style];
  if (!onPress) return <View testID={testID} style={s}>{children}</View>;
  return (
    <Pressable testID={testID} accessibilityRole="button" onPress={() => { haptic.tap(); onPress(); }} style={({ pressed }) => [s, { opacity: pressed ? 0.85 : 1, transform: [{ scale: pressed ? 0.99 : 1 }] }]}>
      {children}
    </Pressable>
  );
}

export function Btn({ label, onPress, kind = 'primary', testID, disabled, style, icon }: {
  label: string; onPress: () => void; kind?: 'primary' | 'ghost' | 'outline' | 'danger'; testID?: string; disabled?: boolean; style?: StyleProp<ViewStyle>; icon?: React.ReactNode;
}) {
  const c = useColors();
  const bg = kind === 'primary' ? c.primary : kind === 'danger' ? c.destructive : kind === 'outline' ? 'transparent' : c.secondary;
  const fg = kind === 'primary' ? c.primaryForeground : kind === 'danger' ? c.destructiveForeground : c.foreground;
  return (
    <Pressable
      testID={testID}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled }}
      onPress={() => { haptic.soft(); onPress(); }}
      style={({ pressed }) => [
        styles.btn,
        { backgroundColor: bg, borderColor: kind === 'outline' ? c.border : 'transparent', opacity: disabled ? 0.4 : pressed ? 0.85 : 1, transform: [{ scale: pressed ? 0.98 : 1 }] },
        style,
      ]}
    >
      {icon}
      <T variant="body" color={fg} style={{ fontFamily: F.bold, textAlign: 'center' }}>{label}</T>
    </Pressable>
  );
}

export function Chip({ label, active, onPress, testID, icon }: { label: string; active: boolean; onPress: () => void; testID?: string; icon?: React.ReactNode }) {
  const c = useColors();
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      onPress={() => { haptic.tap(); onPress(); }}
      style={[styles.chip, { backgroundColor: active ? c.primary : c.secondary, borderColor: active ? c.primary : c.border }]}
    >
      {icon}
      <T variant="small" color={active ? c.primaryForeground : c.secondaryForeground} style={{ fontFamily: active ? F.bold : F.medium }}>{label}</T>
    </Pressable>
  );
}

export type Tone = 'plain' | 'gold' | 'sage' | 'moon' | 'amber';

function toneColors(c: ReturnType<typeof useColors>, tone: Tone) {
  switch (tone) {
    case 'gold': return { grad: c.tintGold, badge: c.badgeGold, icon: c.gold };
    case 'sage': return { grad: c.tintSage, badge: c.badgeSage, icon: c.sage };
    case 'moon': return { grad: c.tintMoon, badge: c.badgeMoon, icon: c.moonGlow };
    case 'amber': return { grad: c.tintAmber, badge: c.badgeGold, icon: c.primaryText };
    default: return { grad: null, badge: c.badgeGold, icon: c.primaryText };
  }
}

/** Round icon holder for card headers: 36px (radius 12) or 72px hero (radius 24). */
export function IconBadge({ tone = 'gold', icon, lib = 'feather', size = 36 }: {
  tone?: Tone; icon: string; lib?: 'feather' | 'mci'; size?: 36 | 72;
}) {
  const c = useColors();
  const tc = toneColors(c, tone);
  const glyph = size === 72 ? 36 : 20;
  return (
    <View accessible={false} importantForAccessibility="no-hide-descendants" style={{ width: size, height: size, borderRadius: size === 72 ? 24 : 12, backgroundColor: tc.badge, alignItems: 'center', justifyContent: 'center' }}>
      {lib === 'mci'
        ? <MaterialCommunityIcons name={icon as never} size={glyph} color={tc.icon} />
        : <Feather name={icon as never} size={glyph} color={tc.icon} />}
    </View>
  );
}

/** Display-only tag: tone background, optional 15px icon + 13px text. */
export function Tag({ label, tone = 'gold', icon }: { label: string; tone?: Tone; icon?: string }) {
  const c = useColors();
  const tc = toneColors(c, tone);
  return (
    <View style={[styles.tag, { backgroundColor: tc.badge }]}>
      {icon ? <Feather name={icon as never} size={15} color={tc.icon} /> : null}
      <T variant="small" color={c.foreground} style={{ fontSize: 13, fontFamily: F.medium }}>{label}</T>
    </View>
  );
}

/** Card with a tint gradient and an optional header (IconBadge + title + trailing control). */
export function SectionCard({ tone = 'plain', icon, iconLib, title, trailing, children, style, testID }: {
  tone?: Tone; icon?: string; iconLib?: 'feather' | 'mci'; title?: string; trailing?: React.ReactNode;
  children?: React.ReactNode; style?: StyleProp<ViewStyle>; testID?: string;
}) {
  const c = useColors();
  const { isRTL } = useApp();
  const tc = toneColors(c, tone);
  const body = (
    <>
      {title ? (
        <View style={[styles.sectionHead, { flexDirection: 'row' }]}>
          {icon ? <IconBadge tone={tone} icon={icon} lib={iconLib} /> : null}
          <View style={{ flex: 1 }}><T variant="title" style={{ fontSize: 18, lineHeight: isRTL ? 29 : 24 }}>{title}</T></View>
          {trailing}
        </View>
      ) : null}
      {children}
    </>
  );
  const box: ViewStyle = { borderRadius: c.radius, borderWidth: StyleSheet.hairlineWidth, borderColor: c.border, padding: 16, gap: 12, overflow: 'hidden' };
  if (!tc.grad) return <View testID={testID} style={[box, { backgroundColor: c.card }, style]}>{body}</View>;
  return (
    <View testID={testID} style={[box, { backgroundColor: c.card }, style]}>
      <LinearGradient colors={tc.grad as [string, string, string]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} pointerEvents="none" />
      {body}
    </View>
  );
}

export function Segmented<K extends string>({ options, value, onChange, testID }: {
  options: { key: K; label: string }[]; value: K; onChange: (k: K) => void; testID?: string;
}) {
  const c = useColors();
  return (
    <View testID={testID} style={[styles.seg, { backgroundColor: c.secondary, borderColor: c.border }]}>
      {options.map((o) => {
        const on = o.key === value;
        return (
          <Pressable key={o.key} testID={`${testID}-${o.key}`} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={() => { haptic.tap(); onChange(o.key); }} style={[styles.segItem, on && { backgroundColor: c.card }]}>
            <T variant="small" color={on ? c.foreground : c.mutedForeground} style={{ fontFamily: F.medium, textAlign: 'center' }}>{o.label}</T>
          </Pressable>
        );
      })}
    </View>
  );
}

export function SwitchRow({ title, note, value, onChange, disabled, testID }: {
  title: string; note?: string; value: boolean; onChange: (v: boolean) => void; disabled?: boolean; testID?: string;
}) {
  const c = useColors();
  return (
    <View style={[styles.row, { opacity: disabled ? 0.5 : 1 }]}>
      <View style={{ flex: 1, gap: 3 }}>
        <T>{title}</T>
        {note ? <T variant="small">{note}</T> : null}
      </View>
      <Switch
        testID={testID}
        disabled={disabled}
        accessibilityLabel={title}
        value={value}
        onValueChange={(v) => { haptic.tap(); onChange(v); }}
        trackColor={{ true: c.primary, false: c.faint }}
        thumbColor={c.foreground}
        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        style={{ minHeight: 44, minWidth: 52 }}
      />
    </View>
  );
}

export function Sheet({ visible, onClose, children, testID, scroll, footer }: {
  visible: boolean; onClose: () => void; children: React.ReactNode; testID?: string; scroll?: boolean; footer?: React.ReactNode;
}) {
  const c = useColors();
  const { isRTL } = useApp();
  const { bottom } = useWebInsets();
  const { height: winH } = useWindowDimensions();
  // Leave room for the handle, footer and bottom inset so the footer is never clipped.
  const bodyMax = Math.max(240, Math.min(600, winH - 120 - bottom - (footer ? 80 : 0)));
  const y = useRef(new Animated.Value(40)).current;
  useEffect(() => {
    if (visible) { y.setValue(40); Animated.spring(y, { toValue: 0, useNativeDriver: ND, damping: 18 }).start(); }
  }, [visible, y]);
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View {...({ dir: dirProps(isRTL).dir } as object)} style={[{ flex: 1, justifyContent: 'flex-end' }, dirProps(isRTL).style]}>
        <Pressable testID={`${testID}-scrim`} accessibilityRole="button" accessibilityLabel="Close" style={[StyleSheet.absoluteFill, { backgroundColor: c.scrim }]} onPress={onClose} />
        <Animated.View testID={testID} style={[styles.sheet, { backgroundColor: c.card, borderColor: c.border, paddingBottom: bottom + 20, transform: [{ translateY: y }] }]}>
          <View style={[styles.handle, { backgroundColor: c.faint }]} />
          {scroll ? <ScrollView style={{ maxHeight: bodyMax, flexGrow: 0 }} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 14 }} showsVerticalScrollIndicator={false}>{children}</ScrollView> : <View style={{ gap: 14 }}>{children}</View>}
          {footer ? <View style={{ marginTop: 14 }}>{footer}</View> : null}
        </Animated.View>
      </View>
    </Modal>
  );
}

function resolveCreditUrl(s: Scripture): string | undefined {
  if (s.creditUrl) return s.creditUrl;
  if (!s.credit) return undefined;
  if (s.credit.includes('QuranEnc.com')) return 'https://quranenc.com';
  if (s.credit.includes('HadeethEnc.com')) return 'https://hadeethenc.com';
  return undefined;
}

export function ScriptureCard({ s, testID, compact = false }: { s: Scripture; testID?: string; compact?: boolean }) {
  const c = useColors();
  const { settings } = useApp();
  const lang = settings.lang;
  const creditUrl = resolveCreditUrl(s);
  const creditDomain = s.credit?.includes('QuranEnc.com')
    ? 'QuranEnc.com'
    : s.credit?.includes('HadeethEnc.com')
      ? 'HadeethEnc.com'
      : null;

  const openCredit = () => {
    if (!creditUrl) return;
    Linking.openURL(creditUrl).catch(() => {});
  };

  return (
    <View
      testID={testID}
      style={[
        styles.scripture,
        compact && styles.scriptureCompact,
        { borderColor: c.border, backgroundColor: c.card },
      ]}
    >
      <T variant="small" color={c.primary} style={{ textAlign: 'center', fontSize: 11.5, fontFamily: lang === 'ar' ? F.arabicBold : F.bold, letterSpacing: 0.3 }}>
        {s.source[lang]}
      </T>
      {s.arabic ? (
        <Text
          style={{
            fontFamily: F.arabic,
            fontSize: compact ? 18 : 20,
            lineHeight: compact ? 31 : 36,
            color: c.foreground,
            textAlign: 'center',
            writingDirection: 'rtl',
          }}
        >
          {s.arabic}
        </Text>
      ) : null}
      {scriptureLines(s, lang).map((line) => (
        <T
          key={line}
          variant="small"
          style={{ textAlign: 'center', fontStyle: 'italic', fontSize: compact ? 12.5 : 13, lineHeight: compact ? 18 : 20 }}
          color={c.secondaryForeground}
        >
          {line}
        </T>
      ))}
      {s.credit ? (
        creditUrl && creditDomain ? (
          <Pressable
            onPress={openCredit}
            accessibilityRole="link"
            accessibilityLabel={s.credit}
            hitSlop={6}
            style={{ alignSelf: 'center', paddingTop: 2 }}
          >
            <T variant="small" style={{ textAlign: 'center', fontSize: 10.5, lineHeight: 15, opacity: 0.88 }} color={c.textSoft}>
              {s.credit.split(creditDomain)[0]}
              <Text style={{ color: c.primary, textDecorationLine: 'underline' }}>{creditDomain}</Text>
              {s.credit.split(creditDomain)[1] ?? ''}
            </T>
          </Pressable>
        ) : (
          <T variant="small" style={{ textAlign: 'center', fontSize: 10.5, lineHeight: 15, opacity: 0.82 }} color={c.textSoft}>
            {s.credit}
          </T>
        )
      ) : null}
    </View>
  );
}

export function Skeleton({ h, w, style }: { h: number; w?: number | `${number}%`; style?: StyleProp<ViewStyle> }) {
  const c = useColors();
  const o = useRef(new Animated.Value(0.4)).current;
  useEffect(() => {
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(o, { toValue: 0.9, duration: 900, useNativeDriver: ND }),
      Animated.timing(o, { toValue: 0.4, duration: 900, useNativeDriver: ND }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [o]);
  return <Animated.View style={[{ height: h, width: w ?? '100%', borderRadius: 12, backgroundColor: c.muted, opacity: o }, style]} />;
}

export function FadeIn({ children, delay = 0, style }: { children: React.ReactNode; delay?: number; style?: StyleProp<ViewStyle> }) {
  const o = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (Platform.OS === 'web') return;
    Animated.timing(o, { toValue: 1, duration: 520, delay, useNativeDriver: ND }).start();
  }, [o, delay]);
  if (Platform.OS === 'web') {
    return <View style={style}>{children}</View>;
  }
  return (
    <Animated.View style={[style, { opacity: o, transform: [{ translateY: o.interpolate({ inputRange: [0, 1], outputRange: [10, 0] }) }] }]}>
      {children}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  btn: { minHeight: 54, borderRadius: 999, paddingHorizontal: 22, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, borderWidth: 1 },
  chip: { minHeight: 44, paddingHorizontal: 16, paddingVertical: 8, borderRadius: 999, borderWidth: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  tag: { minHeight: 28, paddingHorizontal: 10, borderRadius: 999, flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start' },
  sectionHead: { alignItems: 'center', gap: 12 },
  seg: { flexDirection: 'row', borderRadius: 999, padding: 4, borderWidth: StyleSheet.hairlineWidth },
  segItem: { flex: 1, paddingVertical: 9, borderRadius: 999, alignItems: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 6, minHeight: 48 },
  sheet: { borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingHorizontal: 22, paddingTop: 10, borderWidth: StyleSheet.hairlineWidth },
  handle: { width: 38, height: 4, borderRadius: 2, alignSelf: 'center', marginBottom: 14 },
  scripture: { borderRadius: 18, borderWidth: StyleSheet.hairlineWidth, padding: 14, gap: 6 },
  scriptureCompact: { borderRadius: 16, paddingVertical: 11, paddingHorizontal: 14, gap: 5 },
});
