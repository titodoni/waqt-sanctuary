import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useApp } from '@/context/AppContext';
import { useColors } from '@/hooks/useColors';
import { haptic } from '@/lib/haptics';
import { F, ND, T, useWebInsets } from '@/components/ui';

const POSTS = [
  { handle: 'kopi.senja.jkt', likes: 2841, tone: 'feedA', caption: { en: 'third oat latte this week, no regrets', id: 'latte oat ketiga minggu ini, tanpa penyesalan', ms: 'latte oat ketiga minggu ini, tiada penyesalan', ar: 'ثالث لاتيه بالشوفان هذا الأسبوع، بلا ندم' } },
  { handle: 'rafi.climbs', likes: 918, tone: 'feedB', caption: { en: 'bouldering at 6am, who is with me', id: 'bouldering jam 6 pagi, siapa ikut', ms: 'bouldering pukul 6 pagi, siapa nak ikut', ar: 'تسلّق في السادسة صباحًا، من معي؟' } },
  { handle: 'nadiraa.studio', likes: 5207, tone: 'feedC', caption: { en: 'new batik drop on friday, link in bio', id: 'koleksi batik baru hari Jumat, tautan di bio', ms: 'koleksi batik baharu hari Jumaat, pautan di bio', ar: 'تشكيلة باتيك جديدة يوم الجمعة، الرابط في التعريف' } },
  { handle: 'thursday.ramen', likes: 1366, tone: 'feedA', caption: { en: 'rate this bowl from 1 to 10', id: 'nilai mangkuk ini dari 1 sampai 10', ms: 'nilai mangkuk ini dari 1 hingga 10', ar: 'قيّم هذا الطبق من ١ إلى ١٠' } },
  { handle: 'sky.over.bandung', likes: 7712, tone: 'feedB', caption: { en: 'golden hour did not miss today', id: 'golden hour hari ini tidak meleset', ms: 'waktu keemasan hari ini memang cantik', ar: 'الساعة الذهبية لم تُخيّب اليوم' } },
  { handle: 'meme.archive.id', likes: 12093, tone: 'feedC', caption: { en: 'me pretending the deadline is next week', id: 'aku pura-pura tenggatnya minggu depan', ms: 'saya berpura-pura tarikh akhir minggu depan', ar: 'أنا أتظاهر بأن الموعد النهائي الأسبوع القادم' } },
] as const;

const NUM_LOCALE = { en: 'en-GB', id: 'id-ID', ms: 'ms-MY', ar: 'ar' } as const;

export default function ScrollSimulation() {
  const c = useColors();
  const { t, settings } = useApp();
  const lang = settings.lang;
  const fmt = (n: number) => { try { return n.toLocaleString(NUM_LOCALE[lang]); } catch { return String(n); } };
  const { top, bottom } = useWebInsets();
  const [left, setLeft] = useState(4);
  const y = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.timing(y, { toValue: -2000, duration: 4000, easing: Easing.inOut(Easing.quad), useNativeDriver: ND }).start();
    const started = Date.now();
    const id = setInterval(() => {
      const remain = 4 - Math.floor((Date.now() - started) / 1000);
      setLeft(Math.max(0, remain));
      if (Date.now() - started >= 4000) {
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
                <T variant="small" color={c.foreground} style={{ fontFamily: F.bold }}>{p.handle.charAt(0).toLocaleUpperCase('en')}</T>
              </View>
              <T variant="small" color={c.foreground} style={{ fontFamily: F.bold }}>{p.handle}</T>
            </View>
            <View style={[styles.media, { backgroundColor: c[p.tone] }]} />
            <View style={styles.actions}>
              <Feather name="heart" size={20} color={c.foreground} />
              <Feather name="message-circle" size={20} color={c.foreground} />
              <Feather name="send" size={20} color={c.foreground} />
            </View>
            <T variant="small" color={c.foreground} style={{ paddingHorizontal: 14 }}>{fmt(p.likes)} · {p.caption[lang]}</T>
          </View>
        ))}
      </Animated.View>

      <View pointerEvents="none" style={[styles.top, { paddingTop: top + 8 }]}>
        <View style={[styles.simBadge, { borderColor: c.border, backgroundColor: c.card }]}>
          <T variant="small" color={c.primary} style={{ fontSize: 11, fontFamily: F.medium }}>{t('demoPill')} · {t('simLabel')}</T>
        </View>
      </View>
      <View style={[styles.countWrap, { bottom: bottom + 30, backgroundColor: c.card, borderColor: c.border }]}>
        <T variant="small" color={c.foreground} style={{ fontFamily: F.medium }}>{t('simCountdown', { n: fmt(left) })}</T>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  top: { position: 'absolute', left: 0, right: 0, top: 0, alignItems: 'center', paddingBottom: 0, backgroundColor: 'transparent' },
  simBadge: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 },
  postHead: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14 },
  avatar: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  media: { width: '100%', aspectRatio: 1 },
  actions: { flexDirection: 'row', gap: 16, paddingHorizontal: 14 },
  countWrap: { position: 'absolute', alignSelf: 'center', paddingHorizontal: 18, paddingVertical: 10, borderRadius: 999, borderWidth: 1 },
});
