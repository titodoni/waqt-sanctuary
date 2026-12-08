import React from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { useColors } from '@/hooks/useColors';
import { Feather } from '@expo/vector-icons';
import { BlurView } from 'expo-blur';
import { isLiquidGlassAvailable } from 'expo-glass-effect';
import { Tabs } from 'expo-router';
import { NativeTabs } from 'expo-router/native-tabs';
import { SymbolView } from 'expo-symbols';
import { useApp } from '@/context/AppContext';
import { WebSimBanner } from '@/components/WebSimBanner';

function NativeTabLayout() {
  const { t } = useApp();
  return (
    <NativeTabs>
      <NativeTabs.Trigger name="index">
        <NativeTabs.Trigger.Icon sf={{ default: 'sun.horizon', selected: 'sun.horizon.fill' }} />
        <NativeTabs.Trigger.Label>{t('tabNow')}</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="stats">
        <NativeTabs.Trigger.Icon sf={{ default: 'circle.grid.3x3', selected: 'circle.grid.3x3.fill' }} />
        <NativeTabs.Trigger.Label>{t('tabStats')}</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="you">
        <NativeTabs.Trigger.Icon sf={{ default: 'person', selected: 'person.fill' }} />
        <NativeTabs.Trigger.Label>{t('tabYou')}</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}

function ClassicTabLayout() {
  const c = useColors();
  const { t } = useApp();
  const isIOS = Platform.OS === 'ios';
  const isWeb = Platform.OS === 'web';
  const icon = (sf: 'sun.horizon' | 'circle.grid.3x3' | 'person', fe: keyof typeof Feather.glyphMap) =>
    ({ color }: { color: unknown }) =>
      isIOS ? <SymbolView name={sf} tintColor={String(color)} size={24} /> : <Feather name={fe} size={21} color={String(color)} />;
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: c.primary,
        tabBarInactiveTintColor: c.mutedForeground,
        tabBarLabelStyle: { fontFamily: 'DMSans_500Medium', fontSize: 11 },
        tabBarStyle: {
          position: 'absolute',
          backgroundColor: isIOS ? 'transparent' : c.background,
          borderTopWidth: isWeb ? 1 : 0,
          borderTopColor: c.border,
          elevation: 0,
          ...(isWeb ? { height: 84 } : {}),
        },
        tabBarBackground: () =>
          isIOS ? (
            <BlurView intensity={90} tint={c.scheme === 'dark' ? 'dark' : 'light'} style={StyleSheet.absoluteFill} />
          ) : (
            <View style={[StyleSheet.absoluteFill, { backgroundColor: c.background }]} />
          ),
      }}
    >
      <Tabs.Screen name="index" options={{ title: t('tabNow'), tabBarButtonTestID: 'tab-now', tabBarIcon: icon('sun.horizon', 'sunrise') }} />
      <Tabs.Screen name="stats" options={{ title: t('tabStats'), tabBarButtonTestID: 'tab-stats', tabBarIcon: icon('circle.grid.3x3', 'grid') }} />
      <Tabs.Screen name="you" options={{ title: t('tabYou'), tabBarButtonTestID: 'tab-you', tabBarIcon: icon('person', 'user') }} />
    </Tabs>
  );
}

export default function TabLayout() {
  const tabs = isLiquidGlassAvailable() ? <NativeTabLayout /> : <ClassicTabLayout />;
  // Native keeps the tab navigator as the root; only the browser demo gets the simulation notice.
  if (Platform.OS !== 'web') return tabs;
  return (
    <View style={{ flex: 1 }}>
      <WebSimBanner />
      <View style={{ flex: 1 }}>{tabs}</View>
    </View>
  );
}
