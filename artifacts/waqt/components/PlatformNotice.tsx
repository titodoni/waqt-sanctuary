import React from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import * as Linking from 'expo-linking';
import { useApp } from '@/context/AppContext';
import { useColors } from '@/hooks/useColors';
import { hasNativeAndroidGuard } from '@/lib/nativeGuard';
import { APK_URL } from '@/lib/links';
import { haptic } from '@/lib/haptics';
import { Btn, F, T } from '@/components/ui';

/**
 * Calm, honest platform disclosure shown on Web, iOS, and Expo Go.
 * Download APK button is shown only on Web and Android-without-guard (never iOS).
 */
export function PlatformNotice({ testID = 'platform-notice' }: { testID?: string }) {
  const c = useColors();
  const { t } = useApp();

  if (hasNativeAndroidGuard()) return null;

  const canOfferApk = Platform.OS === 'web' || Platform.OS === 'android';

  const openApk = () => {
    haptic.tap();
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      window.open(APK_URL, '_blank', 'noopener,noreferrer');
    } else {
      void Linking.openURL(APK_URL);
    }
  };

  return (
    <View
      testID={testID}
      style={[styles.card, { borderColor: c.border, backgroundColor: c.card }]}
    >
      <View style={styles.header}>
        <Feather name="smartphone" size={15} color={c.primary} />
        <T variant="small" color={c.foreground} style={{ fontFamily: F.medium, flex: 1 }}>
          {t('webSimTitle')}
        </T>
      </View>
      <T variant="small" style={{ fontSize: 12.5, lineHeight: 18 }}>
        {t('webSimBody')}
      </T>
      {canOfferApk ? (
        <Btn
          testID={`${testID}-apk`}
          kind="outline"
          label={t('downloadApk')}
          icon={<Feather name="download" size={15} color={c.foreground} />}
          onPress={openApk}
          style={{ marginTop: 4 }}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: 8,
    padding: 14,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
});
