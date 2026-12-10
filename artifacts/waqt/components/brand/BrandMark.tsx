import React, { useId } from 'react';
import { View } from 'react-native';
import Svg, { Circle, Defs, G, Line, LinearGradient, Path, RadialGradient, Stop } from 'react-native-svg';
import { useColors } from '@/hooks/useColors';

/**
 * waqt. mark: a gold crescent hugging a thin clock dial with ticks on the right arc
 * (vector approximation of assets/images/icon.png, theme-aware, no text inside the dial).
 * Always LTR: the mark does not mirror in RTL.
 */
export type BrandMarkSize = 'sm' | 'md' | 'lg';
const PX: Record<BrandMarkSize, number> = { sm: 28, md: 56, lg: 96 };

// Geometry in a 512-unit space (taken from the icon): dial centre (260,258), radius 150.
const CX = 260;
const CY = 258;
const R = 150;
const rad = (deg: number) => (deg * Math.PI) / 180;
const pt = (deg: number, r: number) => ({ x: CX + r * Math.cos(rad(deg)), y: CY + r * Math.sin(rad(deg)) });
const TIP1 = pt(-95, R);
const TIP2 = pt(62, R);
const f = (n: number) => n.toFixed(1);

// Crescent: outer arc through the left from the top tip to the bottom tip, inner arc back.
const CRESCENT = `M ${f(TIP1.x)} ${f(TIP1.y)} A ${R} ${R} 0 1 0 ${f(TIP2.x)} ${f(TIP2.y)} A ${R} ${R} 0 0 1 ${f(TIP1.x)} ${f(TIP1.y)} Z`;
// Dial rim on the open (right) side only.
const RIM_END = pt(62, R);
const RIM_START = pt(-90, R);
const RIM = `M ${f(RIM_START.x)} ${f(RIM_START.y)} A ${R} ${R} 0 0 1 ${f(RIM_END.x)} ${f(RIM_END.y)}`;
const TICKS = Array.from({ length: 37 }, (_, i) => {
  const deg = -90 + i * 5;
  const major = i % 5 === 0;
  const a = pt(deg, major ? R - 26 : R - 14);
  const b = pt(deg, R - 4);
  return { key: i, major, x1: a.x, y1: a.y, x2: b.x, y2: b.y };
}).filter((t) => t.key <= 30); // stop where the crescent's lower tip begins

export function BrandMark({ size = 'md', halo = false }: { size?: BrandMarkSize; halo?: boolean }) {
  const c = useColors();
  const px = PX[size];
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const gid = `bm${uid}`;
  const hid = `bh${uid}`;
  const dark = c.scheme === 'dark';
  const pad = halo ? 60 : 8;
  const vb = `${CX - R - pad} ${CY - R - pad} ${2 * (R + pad)} ${2 * (R + pad)}`;
  return (
    <View accessible={false} importantForAccessibility="no-hide-descendants" style={{ width: px, height: px }}>
      <Svg width={px} height={px} viewBox={vb}>
        <Defs>
          <LinearGradient id={gid} x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={dark ? c.gold : '#C98A2E'} />
            <Stop offset="1" stopColor={dark ? c.primary : c.primary} />
          </LinearGradient>
          <RadialGradient id={hid} cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor={c.haloFirst} stopOpacity={0.9} />
            <Stop offset="1" stopColor={c.haloFirst} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        {halo ? <Circle cx={CX} cy={CY} r={R + pad} fill={`url(#${hid})`} /> : null}
        <Path d={CRESCENT} fill={`url(#${gid})`} />
        <Path d={RIM} stroke={c.primary} strokeWidth={size === 'sm' ? 7 : 4} strokeOpacity={0.85} fill="none" strokeLinecap="round" />
        <G>
          {TICKS.filter((t) => size !== 'sm' || t.major).map((t) => (
            <Line
              key={t.key}
              x1={t.x1} y1={t.y1} x2={t.x2} y2={t.y2}
              stroke={c.primary}
              strokeWidth={size === 'sm' ? 12 : t.major ? 6 : 4}
              strokeLinecap="round"
              strokeOpacity={t.major ? 1 : 0.75}
            />
          ))}
        </G>
      </Svg>
    </View>
  );
}
