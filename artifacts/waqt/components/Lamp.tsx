import React, { useEffect, useId, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Platform, View } from 'react-native';
import Svg, { Circle, Defs, Line, Path, RadialGradient, Rect, Stop } from 'react-native-svg';
import { useColors } from '@/hooks/useColors';

/**
 * Oil lamp, the shared "a prayer was lit" glyph (DESIGN_SYSTEM.md 5.1).
 *  first = began at the call (bright, rays), near = soon after (warm, smaller flame),
 *  later = prayed, shown without timing (sage outline), empty = not lit (dashed),
 *  rest = rest day (moon crescent, counts as lit).
 * `next` adds the one breathing halo (use on at most one lamp per screen). Never red.
 */
export type LampState = 'first' | 'near' | 'later' | 'empty' | 'rest';

const ND = Platform.OS !== 'web';

/** True when the OS asks for reduced motion. Defaults to false until known. */
export function useReduceMotion(): boolean {
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled().then((v) => { if (alive) setReduce(Boolean(v)); }).catch(() => {});
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', (v) => setReduce(Boolean(v)));
    return () => { alive = false; sub.remove(); };
  }, []);
  return reduce;
}

export function Lamp({
  state, size = 34, next = false, ignite = false, delay = 0, accessibilityLabel,
}: {
  state: LampState; size?: number; next?: boolean; ignite?: boolean; delay?: number; accessibilityLabel?: string;
}) {
  const c = useColors();
  const reduce = useReduceMotion();
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const gid = `lh${uid}`;
  const breathe = useRef(new Animated.Value(0)).current;
  const lit = useRef(new Animated.Value(ignite ? 0 : 1)).current;

  // Ignite once on first appearance (skipped under reduced motion).
  useEffect(() => {
    if (!ignite || reduce) { lit.setValue(1); return; }
    lit.setValue(0);
    Animated.timing(lit, { toValue: 1, duration: 550, delay, easing: Easing.bezier(0.2, 0.8, 0.2, 1), useNativeDriver: ND }).start();
  }, [ignite, reduce, delay, lit]);

  // The single looping halo. Static under reduced motion.
  useEffect(() => {
    if (!next || reduce) { breathe.setValue(0.5); return; }
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(breathe, { toValue: 1, duration: 1400, easing: Easing.inOut(Easing.ease), useNativeDriver: ND }),
      Animated.timing(breathe, { toValue: 0, duration: 1400, easing: Easing.inOut(Easing.ease), useNativeDriver: ND }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [next, reduce, breathe]);

  const halo = state === 'first' ? c.haloFirst : state === 'near' ? c.haloNear : state === 'rest' ? c.haloMoon : next ? c.haloNear : null;
  const stroke = state === 'first' ? c.lampFirstEdge : state === 'near' ? c.lampNearEdge : state === 'later' ? c.sage : c.faint;
  const dashed = state === 'empty';

  const bowl = 'M9 29 H39 Q39 39 24 40 Q9 39 9 29 Z';
  const flameBig = 'M24 8 C29.5 14 30.5 19.5 24 25 C17.5 19.5 18.5 14 24 8 Z';
  const flameSmall = 'M24 14 C27.8 18 28.2 21.5 24 25 C19.8 21.5 20.2 18 24 14 Z';
  const flameTiny = 'M24 17.5 C26.6 20.3 26.8 22.6 24 25 C21.2 22.6 21.4 20.3 24 17.5 Z';

  return (
    <View
      accessible={accessibilityLabel != null}
      accessibilityLabel={accessibilityLabel}
      accessibilityRole={accessibilityLabel != null ? 'image' : undefined}
      importantForAccessibility={accessibilityLabel != null ? 'yes' : 'no-hide-descendants'}
      style={{ width: size, height: size }}
    >
      {halo ? (
        <Animated.View
          pointerEvents="none"
          style={{
            position: 'absolute', left: -size * 0.25, top: -size * 0.25, width: size * 1.5, height: size * 1.5,
            opacity: next ? breathe.interpolate({ inputRange: [0, 1], outputRange: [0.5, 1] }) : (reduce ? 0.6 : lit),
            transform: [{ scale: next ? breathe.interpolate({ inputRange: [0, 1], outputRange: [0.92, 1.12] }) : 1 }],
          }}
        >
          <Svg width={size * 1.5} height={size * 1.5} viewBox="0 0 48 48">
            <Defs>
              <RadialGradient id={gid} cx="50%" cy="50%" r="50%">
                <Stop offset="0" stopColor={halo} stopOpacity={1} />
                <Stop offset="1" stopColor={halo} stopOpacity={0} />
              </RadialGradient>
            </Defs>
            <Circle cx={24} cy={24} r={24} fill={`url(#${gid})`} />
          </Svg>
        </Animated.View>
      ) : null}
      <Animated.View
        style={{
          width: size, height: size, opacity: lit,
          transform: [{ scale: lit.interpolate({ inputRange: [0, 0.7, 1], outputRange: [0.6, 1.08, 1] }) }],
        }}
      >
        <Svg width={size} height={size} viewBox="0 0 48 48">
          {state === 'rest' ? (
            <Path d="M31 9 A15 15 0 1 0 39 33 A12 12 0 1 1 31 9 Z" fill={c.moonGlow} stroke={c.moonGlow} strokeWidth={1} strokeLinejoin="round" />
          ) : (
            <>
              {state === 'first' ? (
                <>
                  <Line x1={24} y1={2} x2={24} y2={5} stroke={c.lampFirstEdge} strokeWidth={2} strokeLinecap="round" />
                  <Line x1={13} y1={9} x2={15.5} y2={12} stroke={c.lampFirstEdge} strokeWidth={2} strokeLinecap="round" />
                  <Line x1={35} y1={9} x2={32.5} y2={12} stroke={c.lampFirstEdge} strokeWidth={2} strokeLinecap="round" />
                </>
              ) : null}
              <Rect x={19} y={25} width={10} height={4} rx={1} fill={state === 'first' ? c.lampFirst : state === 'near' ? c.lampNear : 'none'} stroke={stroke} strokeWidth={1.6} strokeDasharray={dashed ? '2.5 2.5' : undefined} />
              <Path
                d={bowl}
                fill={state === 'first' ? c.lampFirst : state === 'near' ? c.lampNear : 'none'}
                stroke={stroke}
                strokeWidth={1.8}
                strokeLinejoin="round"
                strokeDasharray={dashed ? '2.5 2.5' : undefined}
              />
              {state === 'first' ? <Path d={flameBig} fill={c.flameHi} stroke={c.lampFirstEdge} strokeWidth={1.4} strokeLinejoin="round" /> : null}
              {state === 'near' ? <Path d={flameSmall} fill={c.flameHi} stroke={c.lampNearEdge} strokeWidth={1.4} strokeLinejoin="round" /> : null}
              {state === 'later' ? <Path d={flameTiny} fill="none" stroke={c.sage} strokeWidth={1.6} strokeLinejoin="round" /> : null}
            </>
          )}
        </Svg>
      </Animated.View>
    </View>
  );
}
