import React from 'react';
import { Platform, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useColors } from '@/hooks/useColors';
import { useApp } from '@/context/AppContext';
import { T } from '@/components/ui';

/** Browser-only notice: the web demo simulates the interruption; real blocking needs the Android APK. */
export function WebSimBanner() {
  const c = useColors();
  const { t } = useApp();
  if (Platform.OS !== 'web') return null;
  return (
    <View
      testID="web-sim-banner"
      accessibilityRole="text"
      style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 8, paddingHorizontal: 14, backgroundColor: c.card, borderBottomWidth: 1, borderBottomColor: c.border }}
    >
      <Feather name="monitor" size={13} color={c.primary} />
      <T variant="small" color={c.foreground} style={{ fontSize: 12, textAlign: 'center', flexShrink: 1 }}>{t('webSimBanner')}</T>
    </View>
  );
}
