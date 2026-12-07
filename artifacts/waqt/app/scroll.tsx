import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useApp } from '@/context/AppContext';
import { useColors } from '@/hooks/useColors';
import { haptic } from '@/lib/haptics';
import { F, T, useWebInsets } from '@/components/ui';

const POSTS = [
  { handle: 'kopi.senja.jkt', caption: 'third oat latte this week, no regrets', likes: 2841, tone: 'feedA' },
  { handle: 'rafi.climbs', caption: 'bouldering session at 6am, who is with me', likes: 918, tone: 'feedB' },
  { handle: 'nadiraa.studio', caption: 'new batik drop on friday, link in bio', likes: 5207, tone: 'feedC' },
  { handle: 'thursday.ramen', caption: 'rate this bowl from 1 to 10', likes: 1366, tone: 'feedA' },
  { handle: 'sky.over.bandung', caption: 'golden hour did not miss today', likes: 7712, tone: 'feedB' },
  { handle: 'meme.archive.id', caption: 'me pretending the deadline is next week', likes: 12093, tone: 'feedC' },
] as const;

export default function ScrollSimulation() {
  const c = useColors();
  const { t } = useApp();
  const { top, bottom } = useWebInsets();
  const [left, setLeft] = useState(3);
  const y = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.timing(y, { toValue: -1500, duration: 3000, easing: Easing.inOut(Easing.quad), useNativeDriver: true }).start();
    const started = Date.now();
    const id = setInterval(() => {
      const remain = 3 - Math.floor((Date.now() - started) / 1000);
      setLeft(Math.max(0, remain));
      if (Date.now() - started >= 3000) {
        clearInterval(id);
        haptic.warn();
        router.replace({ pathname: '/takeover', params: { mode: 'adhan' } });
      }
    }, 100);
    return () => clearInterval(id);
  }, [y]);

  return (
    <View style={{ flex: 1, backgroundColor: c.background, overflow: 'hidden' }} testID="scroll-sim">
      <Animated.View style={{ transform: [{ translateY: y }], paddingTop: top + 70, gap: 18 }}>
        {[...POSTS, ...POSTS].map((p, i) => (
          <View key={i} style={{ gap: 8 }}>
            <View style={styles.postHead}>
              <View style={[styles.avatar, { backgroundColor: c[p.tone] }]}>
                <T variant="small" color={c.foreground} style={{ fontFamily: F.bold }}>{p.handle[0].toUpperCase()}</T>
              </View>
              <T variant="small" color={c.foreground} style={{ fontFamily: F.bold }}>{p.handle}</T>
            </View>
            <View style={[styles.media, { backgroundColor: c[p.tone] }]} />
            <View style={styles.actions}>
              <Feather name="heart" size={20} color={c.foreground} />
              <Feather name="message-circle" size={20} color={c.foreground} />
              <Feather name="send" size={20} color={c.foreground} />
            </View>
            <T variant="small" color={c.foreground} style={{ paddingHorizontal: 14 }}>{p.likes.toLocaleString()} likes · {p.caption}</T>
          </View>
        ))}
      </Animated.View>

      <View style={[styles.top, { paddingTop: top + 8, backgroundColor: c.overlay }]}>
        <View style={[styles.simBadge, { borderColor: c.primary }]}>
          <T variant="label" color={c.primary} style={{ fontSize: 10 }}>{t('simLabel')}</T>
        </View>
      </View>
      <View style={[styles.countWrap, { bottom: bottom + 30, backgroundColor: c.card, borderColor: c.border }]}>
        <T variant="small" color={c.foreground} style={{ fontFamily: F.medium }}>{t('simCountdown', { n: left })}</T>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  top: { position: 'absolute', left: 0, right: 0, top: 0, alignItems: 'center', paddingBottom: 12 },
  simBadge: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 },
  postHead: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14 },
  avatar: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  media: { width: '100%', aspectRatio: 1 },
  actions: { flexDirection: 'row', gap: 16, paddingHorizontal: 14 },
  countWrap: { position: 'absolute', alignSelf: 'center', paddingHorizontal: 18, paddingVertical: 10, borderRadius: 999, borderWidth: 1 },
});
