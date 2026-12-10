import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Dimensions, Easing, Pressable, StyleSheet, View } from 'react-native';
import { useApp } from '@/context/AppContext';
import { useColors } from '@/hooks/useColors';
import { haptic } from '@/lib/haptics';
import { F, ND, T } from '@/components/ui';

/** True when the OS asks for reduced motion (no loops, static halos). */
export function useReduceMotion(): boolean {
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled().then((v) => { if (alive) setReduce(v); }).catch(() => {});
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduce);
    return () => { alive = false; sub.remove(); };
  }, []);
  return reduce;
}

export type ViewHandle = React.ComponentRef<typeof View>;

type Rect = { x: number; y: number; w: number; h: number };

/**
 * Coach mark. Render it as the LAST child of a full-screen container. It measures `target`
 * (ref.measureInWindow), dims everything else with a rounded cut-out, and rings the target.
 * The cut-out stays touchable, so the user taps the real button underneath. Everything outside
 * it swallows touches except the label card ("Got it" dismisses the coach mark only).
 */
export function Spotlight({ visible, target, label, nextLabel, onNext, padding = 6, radius = 999, remeasureKey }: {
  visible: boolean;
  target: React.RefObject<ViewHandle | null>;
  label: string;
  nextLabel: string;
  onNext: () => void;
  padding?: number;
  radius?: number;
  /** Change this to force a re-measure (e.g. when the step changes). */
  remeasureKey?: string | number;
}) {
  const c = useColors();
  const { isRTL } = useApp();
  const reduce = useReduceMotion();
  const rootRef = useRef<ViewHandle>(null);
  const [hole, setHole] = useState<Rect | null>(null);
  const pulse = useRef(new Animated.Value(0)).current;
  const { width: W, height: H } = Dimensions.get('window');

  const measure = useCallback(() => {
    const root = rootRef.current;
    const tgt = target.current;
    if (!root || !tgt) return;
    root.measureInWindow((rx, ry) => {
      tgt.measureInWindow((x, y, w, h) => {
        if (!w || !h) return;
        const next = { x: x - rx - padding, y: y - ry - padding, w: w + padding * 2, h: h + padding * 2 };
        setHole((prev) => (prev && Math.abs(prev.x - next.x) < 1 && Math.abs(prev.y - next.y) < 1 && Math.abs(prev.w - next.w) < 1 && Math.abs(prev.h - next.h) < 1 ? prev : next));
      });
    });
  }, [target, padding]);

  useEffect(() => {
    if (!visible) { setHole(null); return; }
    // The step fades in and the layout can still move: measure a few times.
    const timers = [60, 300, 700, 1400].map((ms) => setTimeout(measure, ms));
    return () => timers.forEach(clearTimeout);
  }, [visible, measure, remeasureKey]);

  useEffect(() => {
    if (!visible || reduce || !hole) { pulse.setValue(0); return; }
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(pulse, { toValue: 1, duration: 1000, easing: Easing.inOut(Easing.sin), useNativeDriver: ND }),
      Animated.timing(pulse, { toValue: 0, duration: 1000, easing: Easing.inOut(Easing.sin), useNativeDriver: ND }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [visible, reduce, hole, pulse]);

  if (!visible) return null;

  const dim = c.scrim;
  const B = Math.max(W, H) * 2; // border thickness that covers the screen around the hole
  const below = hole ? hole.y + hole.h / 2 < H * 0.55 : false;
  const cardStyle = hole
    ? (below ? { top: Math.min(hole.y + hole.h + 14, H - 220) } : { bottom: Math.max(H - hole.y + 14, 20) })
    : { bottom: 40 };

  return (
    <View ref={rootRef} collapsable={false} pointerEvents="box-none" style={StyleSheet.absoluteFill}>
      {hole ? (
        <>
          {/* Visual dim with a rounded hole: a huge transparent-center border ring. */}
          <View pointerEvents="none" style={[StyleSheet.absoluteFill, { overflow: 'hidden' }]}>
            <View
              style={{
                position: 'absolute', left: hole.x - B, top: hole.y - B, width: hole.w + 2 * B, height: hole.h + 2 * B,
                borderWidth: B, borderColor: dim, borderRadius: Math.min(radius, hole.h / 2) + B,
              }}
            />
          </View>
          {/* Touch shields around the hole: the hole itself stays tappable. */}
          <View style={[styles.shield, { left: 0, right: 0, top: 0, height: Math.max(hole.y, 0) }]} />
          <View style={[styles.shield, { left: 0, right: 0, top: hole.y + hole.h, bottom: 0 }]} />
          <View style={[styles.shield, { left: 0, width: Math.max(hole.x, 0), top: hole.y, height: hole.h }]} />
          <View style={[styles.shield, { left: hole.x + hole.w, right: 0, top: hole.y, height: hole.h }]} />
          <Animated.View
            pointerEvents="none"
            style={{
              position: 'absolute', left: hole.x, top: hole.y, width: hole.w, height: hole.h,
              borderRadius: Math.min(radius, hole.h / 2), borderWidth: 2.5, borderColor: c.primary,
              opacity: reduce ? 1 : pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 0.45] }),
              transform: [{ scale: reduce ? 1 : pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.05] }) }],
            }}
          />
        </>
      ) : null}
      {hole ? (
        <View
          accessibilityViewIsModal={false}
          style={[styles.card, cardStyle, { backgroundColor: c.cardRaised, borderColor: c.primary, flexDirection: isRTL ? 'row-reverse' : 'row' }]}
          testID="spotlight-card"
        >
          <View style={{ flex: 1 }}>
            <T variant="body" style={{ fontFamily: F.medium }}>{label}</T>
          </View>
          <Pressable
            testID="spotlight-next"
            accessibilityRole="button"
            onPress={() => { haptic.tap(); onNext(); }}
            style={[styles.next, { backgroundColor: c.primary }]}
          >
            <T variant="small" color={c.primaryForeground} style={{ fontFamily: F.bold }}>{nextLabel}</T>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  shield: { position: 'absolute' },
  card: {
    position: 'absolute', left: 16, right: 16, borderRadius: 18, borderWidth: 1, padding: 14, gap: 12, alignItems: 'center',
  },
  next: { minHeight: 44, minWidth: 64, paddingHorizontal: 16, borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
});
