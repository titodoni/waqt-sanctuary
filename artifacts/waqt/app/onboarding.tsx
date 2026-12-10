import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, AppState, Easing, Platform, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { Feather, MaterialCommunityIcons } from '@expo/vector-icons';
import * as Linking from 'expo-linking';
import { router, useLocalSearchParams } from 'expo-router';
import { Gender, Theme, useApp } from '@/context/AppContext';
import { useColors } from '@/hooks/useColors';
import { useLocationSync } from '@/hooks/useLocationSync';
import { CITY_PRESETS, inferMethodForCoords } from '@/lib/cities';
import { Lang, LANG_NAMES } from '@/lib/i18n';
import { APK_URL } from '@/lib/links';
import { hasNativeAndroidGuard, syncNativeGuard, WaqtGuard, type WaqtGuardPermissions } from '@/lib/nativeGuard';
import { METHOD_SHORT, METHODS } from '@/lib/prayer';
import { haptic } from '@/lib/haptics';
import { Btn, Card, Chip, dirProps, F, FadeIn, ND, Segmented, T, useWebInsets } from '@/components/ui';
import { AmbientGlow, LocationNotice } from '@/components/prayer';
import { BrandMark } from '@/components/brand/BrandMark';

const APPS: { name: string; icon: keyof typeof MaterialCommunityIcons.glyphMap }[] = [
  { name: 'Instagram', icon: 'instagram' },
  { name: 'TikTok', icon: 'music-note' },
  { name: 'YouTube', icon: 'youtube' },
  { name: 'X', icon: 'alpha-x-box-outline' },
  { name: 'Reddit', icon: 'reddit' },
  { name: 'Snapchat', icon: 'snapchat' },
  { name: 'Threads', icon: 'at' },
  { name: 'Discord', icon: 'chat-outline' },
  { name: 'Netflix', icon: 'movie-open-outline' },
];

type MainStep = 'welcome' | 'appearance' | 'location' | 'apps' | 'blocker' | 'platform';
type BlockerSubStep = 0 | 1 | 2 | 3 | 4 | 5; // 0=notif, 1=restricted, 2=overlay, 3=a11y, 4=battery, 5=ready/test

export default function OnboardingScreen() {
  const c = useColors();
  const { step: initialStep } = useLocalSearchParams<{ step?: string }>();
  const { t, settings, updateSettings, setRestMode, isRTL } = useApp();
  const { top, bottom } = useWebInsets();
  const loc = useLocationSync();
  const nativeGuard = hasNativeAndroidGuard();

  const steps: MainStep[] = nativeGuard
    ? ['welcome', 'appearance', 'location', 'apps', 'blocker']
    : ['welcome', 'appearance', 'location', 'platform'];

  const startIndex = initialStep === 'blocker' && nativeGuard ? steps.indexOf('blocker') : 0;
  const [stepIdx, setStepIdx] = useState(startIndex >= 0 ? startIndex : 0);
  const [blockerSub, setBlockerSub] = useState<BlockerSubStep>(0);
  const [triedA11y, setTriedA11y] = useState(false);
  const [testScheduled, setTestScheduled] = useState(false);

  const [perms, setPerms] = useState<WaqtGuardPermissions>({
    notifications: false,
    overlay: false,
    accessibility: false,
    batteryIgnored: false,
    debugForceUntil: 0,
    lastSyncedAt: 0,
  });

  const refreshPerms = useCallback(() => {
    if (!nativeGuard) return;
    WaqtGuard.getPermissions().then(setPerms).catch(() => {});
  }, [nativeGuard]);

  useEffect(() => {
    refreshPerms();
    if (!nativeGuard) return;
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') refreshPerms();
    });
    return () => sub.remove();
  }, [nativeGuard, refreshPerms]);

  // Auto-select regional method whenever GPS updates coordinates during onboarding
  const prevGpsRef = useRef<number | null>(settings.location.updatedAt);
  useEffect(() => {
    if (
      settings.location.source === 'gps' &&
      settings.location.updatedAt != null &&
      settings.location.updatedAt !== prevGpsRef.current
    ) {
      prevGpsRef.current = settings.location.updatedAt;
      const inferred = inferMethodForCoords(settings.location.lat, settings.location.lng);
      updateSettings({ method: inferred });
    }
  }, [settings.location, updateSettings]);

  // Gentle breathing halo for the welcome lamp
  const breathe = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(breathe, { toValue: 1, duration: 3000, easing: Easing.inOut(Easing.sin), useNativeDriver: ND }),
      Animated.timing(breathe, { toValue: 0, duration: 3000, easing: Easing.inOut(Easing.sin), useNativeDriver: ND }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [breathe]);

  const currentStep = steps[stepIdx] ?? 'welcome';

  const finish = () => {
    haptic.success();
    updateSettings({ onboarded: true });
    syncNativeGuard({ ...settings, onboarded: true });
    router.replace('/(tabs)');
  };

  const goNext = () => {
    haptic.tap();
    if (stepIdx < steps.length - 1) {
      setStepIdx((i) => i + 1);
    } else {
      finish();
    }
  };

  const goBack = () => {
    haptic.tap();
    if (currentStep === 'blocker' && blockerSub > 0) {
      setBlockerSub((s) => (s - 1) as BlockerSubStep);
      return;
    }
    if (stepIdx > 0) {
      setStepIdx((i) => i - 1);
    } else if (settings.onboarded) {
      router.replace('/(tabs)');
    }
  };

  const toggleApp = (name: string) => {
    haptic.tap();
    const has = settings.blockedApps.includes(name);
    updateSettings({
      blockedApps: has
        ? settings.blockedApps.filter((x) => x !== name)
        : [...settings.blockedApps, name],
    });
  };

  const selectCity = (city: (typeof CITY_PRESETS)[number]) => {
    haptic.tap();
    updateSettings({
      location: {
        lat: city.lat,
        lng: city.lng,
        label: city.label,
        source: 'city',
        updatedAt: Date.now(),
      },
      method: city.method,
    });
  };

  const setGender = (g: Gender) => {
    if (g !== 'sister' && settings.restMode) setRestMode(false);
    updateSettings({ gender: g });
  };

  const methodShort = METHOD_SHORT[settings.method] ?? METHODS.find((m) => m.id === settings.method)?.name ?? `#${settings.method}`;
  const canOfferApk = Platform.OS === 'web' || Platform.OS === 'android';

  return (
    <View style={{ flex: 1, backgroundColor: c.background }} testID="onboarding-screen">
      <AmbientGlow tint={c.primary} height={top + 320} />

      {/* Top Navigation + Progress */}
      <View style={[styles.topBar, { paddingTop: top + 12 }]}>
        {stepIdx > 0 || (currentStep === 'blocker' && blockerSub > 0) || settings.onboarded ? (
          <Pressable
            testID="ob-back"
            onPress={goBack}
            hitSlop={12}
            accessibilityRole="button"
            style={styles.topBtn}
          >
            <Feather name={isRTL ? 'chevron-right' : 'chevron-left'} size={20} color={c.mutedForeground} />
          </Pressable>
        ) : (
          <View style={styles.topBtn} />
        )}

        <View style={styles.progressTrack}>
          {steps.map((s, idx) => (
            <View
              key={s}
              style={[
                styles.progressDot,
                {
                  backgroundColor: idx <= stepIdx ? c.primary : c.border,
                  flex: idx === stepIdx ? 1.8 : 1,
                },
              ]}
            />
          ))}
        </View>

        <Pressable
          testID="ob-skip"
          onPress={finish}
          hitSlop={12}
          accessibilityRole="button"
          style={styles.topBtn}
        >
          <T variant="small" color={c.mutedForeground} style={{ fontFamily: F.medium }}>
            {t('skip')}
          </T>
        </Pressable>
      </View>

      <ScrollView
        contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 12, paddingBottom: bottom + 36, gap: 18, flexGrow: 1 }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {/* STEP 1: WELCOME */}
        {currentStep === 'welcome' ? (
          <FadeIn key="ob-welcome" style={{ flex: 1, gap: 20, justifyContent: 'space-between' }}>
            <View style={{ gap: 16, alignItems: 'center', paddingTop: 18 }}>
              <View style={styles.emblemWrap}>
                <Animated.View
                  style={[
                    styles.emblemHalo,
                    {
                      backgroundColor: c.primary,
                      opacity: breathe.interpolate({ inputRange: [0, 1], outputRange: [0.1, 0.24] }),
                      transform: [{ scale: breathe.interpolate({ inputRange: [0, 1], outputRange: [0.88, 1.14] }) }],
                    },
                  ]}
                />
                <View style={[styles.emblemCore, { backgroundColor: c.card, borderColor: c.border }]}>
                  <BrandMark size="md" />
                </View>
              </View>

              <View {...(dirProps(false) as object)}>
                <T variant="display" style={{ fontSize: 38, lineHeight: 44, fontFamily: F.display, letterSpacing: -0.8, writingDirection: 'ltr', textAlign: 'center' }}>
                  waqt<T variant="display" color={c.primary} style={{ fontSize: 38, fontFamily: F.display, writingDirection: 'ltr' }}>.</T>
                </T>
              </View>

              <T variant="title" style={{ textAlign: 'center', fontSize: 22, lineHeight: 30, maxWidth: 320 }}>
                {t('obWelcomeTitle')}
              </T>
              <T variant="small" style={{ textAlign: 'center', lineHeight: 20, maxWidth: 320 }}>
                {t('obWelcomeSub')}
              </T>
            </View>

            <View style={{ gap: 10 }}>
              <PromiseRow icon="shield" title={t('obPromise1Title')} body={t('obPromise1Body')} />
              <PromiseRow icon="lock" title={t('obPromise2Title')} body={t('obPromise2Body')} />
              <PromiseRow icon="heart" title={t('obPromise3Title')} body={t('obPromise3Body')} />
            </View>

            <View style={{ gap: 10, paddingTop: 6 }}>
              <Btn testID="ob-start" label={t('obContinue')} onPress={goNext} />
              <T variant="small" style={{ textAlign: 'center', fontSize: 12 }}>
                {t('obPrivacyLine')}
              </T>
            </View>
          </FadeIn>
        ) : null}

        {/* STEP 2: LANGUAGE & THEME */}
        {currentStep === 'appearance' ? (
          <FadeIn key="ob-appearance" style={{ flex: 1, gap: 18, justifyContent: 'space-between' }}>
            <View style={{ gap: 18 }}>
              <View style={{ gap: 6 }}>
                <T variant="display" style={{ fontSize: 28, lineHeight: 36 }}>{t('obAppearanceTitle')}</T>
                <T variant="small" style={{ lineHeight: 20 }}>{t('obAppearanceSub')}</T>
              </View>

              <View style={{ gap: 10 }}>
                <T variant="small" color={c.foreground} style={{ fontFamily: F.medium }}>{t('language')}</T>
                <View style={styles.langGrid}>
                  {(Object.keys(LANG_NAMES) as Lang[]).map((l) => {
                    const active = settings.lang === l;
                    return (
                      <Pressable
                        key={l}
                        testID={`ob-lang-${l}`}
                        onPress={() => { haptic.tap(); updateSettings({ lang: l }); }}
                        accessibilityRole="button"
                        style={[
                          styles.langCard,
                          {
                            borderColor: active ? c.primary : c.border,
                            backgroundColor: active ? c.primarySoft : c.card,
                          },
                        ]}
                      >
                        <T style={{ fontFamily: F.medium, color: active ? c.accentForeground : c.foreground }}>
                          {LANG_NAMES[l]}
                        </T>
                        {active ? <Feather name="check" size={16} color={c.primary} /> : null}
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              <View style={{ gap: 10 }}>
                <T variant="small" color={c.foreground} style={{ fontFamily: F.medium }}>{t('theme')}</T>
                <View style={styles.themeRow}>
                  <ThemePreviewCard
                    mode="dark"
                    title={t('themeDark')}
                    active={settings.theme === 'dark'}
                    onPress={() => { haptic.tap(); updateSettings({ theme: 'dark' }); }}
                  />
                  <ThemePreviewCard
                    mode="light"
                    title={t('themeLight')}
                    active={settings.theme === 'light'}
                    onPress={() => { haptic.tap(); updateSettings({ theme: 'light' }); }}
                  />
                </View>
              </View>
            </View>

            <Btn testID="ob-appearance-next" label={t('obContinue')} onPress={goNext} />
          </FadeIn>
        ) : null}

        {/* STEP 3: LOCATION, METHOD, OPTIONAL NAME & IDENTITY */}
        {currentStep === 'location' ? (
          <FadeIn key="ob-location" style={{ flex: 1, gap: 16, justifyContent: 'space-between' }}>
            <View style={{ gap: 16 }}>
              <View style={{ gap: 6 }}>
                <T variant="display" style={{ fontSize: 28, lineHeight: 36 }}>{t('obLocationTitle')}</T>
                <T variant="small" style={{ lineHeight: 20 }}>{t('obLocationSub')}</T>
              </View>

              <Card style={{ gap: 12 }}>
                <View style={styles.rowBetween}>
                  <View style={{ flex: 1, gap: 2 }}>
                    <T style={{ fontFamily: F.medium }}>
                      {settings.location.source === 'reference'
                        ? t('obPickYourCity')
                        : settings.location.label}
                    </T>
                    <T variant="small" style={{ writingDirection: 'ltr', textAlign: isRTL ? 'right' : 'left' }}>
                      {methodShort}
                    </T>
                  </View>
                  <Chip
                    testID="ob-sync-gps"
                    label={loc.status === 'syncing' ? t('syncing') : t('syncGps')}
                    active
                    onPress={loc.sync}
                  />
                </View>

                <LocationNotice
                  status={loc.status}
                  canAskAgain={loc.canAskAgain}
                  onRetry={loc.sync}
                  onSettings={loc.openSettings}
                  onReference={loc.useReference}
                  onDismiss={loc.dismiss}
                />

                <T variant="small" style={{ fontSize: 12 }}>{t('obOrPickCity')}</T>
                <View style={styles.wrap}>
                  {CITY_PRESETS.map((city) => {
                    const active = settings.location.source === 'city' && settings.location.label === city.label;
                    return (
                      <Chip
                        key={city.id}
                        testID={`ob-city-${city.id}`}
                        label={city.label}
                        active={active}
                        onPress={() => selectCity(city)}
                      />
                    );
                  })}
                </View>
              </Card>

              <Card style={{ gap: 12 }}>
                <T variant="small" color={c.foreground} style={{ fontFamily: F.medium }}>{t('nameOptional')}</T>
                <TextInput
                  testID="ob-name-input"
                  value={settings.name}
                  onChangeText={(name) => updateSettings({ name })}
                  placeholder={t('namePlaceholder')}
                  placeholderTextColor={c.faint}
                  maxLength={40}
                  style={[
                    styles.input,
                    {
                      color: c.foreground,
                      borderColor: c.border,
                      backgroundColor: c.background,
                      fontFamily: isRTL ? F.arabic : F.body,
                      textAlign: isRTL ? 'right' : 'left',
                    },
                  ]}
                />

                <T variant="small" color={c.foreground} style={{ fontFamily: F.medium, marginTop: 4 }}>{t('identity')}</T>
                <Segmented
                  testID="ob-identity"
                  value={settings.gender}
                  onChange={setGender}
                  options={[
                    { key: 'brother', label: t('brother') },
                    { key: 'sister', label: t('sister') },
                    { key: 'skip', label: t('skip') },
                  ]}
                />
                <T variant="small">{t('identityNote')}</T>
              </Card>
            </View>

            <Btn testID="ob-location-next" label={t('obContinue')} onPress={goNext} />
          </FadeIn>
        ) : null}

        {/* STEP 4 (ANDROID GUARD ONLY): APPS TO PUT DOWN */}
        {currentStep === 'apps' ? (
          <FadeIn key="ob-apps" style={{ flex: 1, gap: 16, justifyContent: 'space-between' }}>
            <View style={{ gap: 14 }}>
              <View style={{ gap: 6 }}>
                <T variant="display" style={{ fontSize: 28, lineHeight: 36 }}>{t('obAppsTitle')}</T>
                <T variant="small" style={{ lineHeight: 20 }}>{t('obAppsSub')}</T>
              </View>

              <View style={styles.appGrid}>
                {APPS.map((app) => {
                  const active = settings.blockedApps.includes(app.name);
                  return (
                    <Pressable
                      key={app.name}
                      testID={`ob-app-${app.name}`}
                      onPress={() => toggleApp(app.name)}
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: active }}
                      style={[
                        styles.appTile,
                        {
                          borderColor: active ? c.primary : c.border,
                          backgroundColor: active ? c.primarySoft : c.card,
                        },
                      ]}
                    >
                      <MaterialCommunityIcons
                        name={app.icon}
                        size={20}
                        color={active ? c.primary : c.mutedForeground}
                      />
                      <T variant="small" color={c.foreground} style={{ flex: 1, fontFamily: F.medium }}>
                        {app.name}
                      </T>
                      <Feather
                        name={active ? 'check-circle' : 'circle'}
                        size={16}
                        color={active ? c.primary : c.faint}
                      />
                    </Pressable>
                  );
                })}
              </View>

              <T variant="small" style={{ lineHeight: 19 }}>{t('blockedNote')}</T>
            </View>

            <Btn testID="ob-apps-next" label={t('obContinue')} onPress={goNext} />
          </FadeIn>
        ) : null}

        {/* STEP 5A (ANDROID GUARD ONLY): GUIDED 5-STEP BLOCKER SETUP */}
        {currentStep === 'blocker' ? (
          <FadeIn key={`ob-blocker-${blockerSub}`} style={{ flex: 1, gap: 16, justifyContent: 'space-between' }}>
            {blockerSub < 5 ? (
              <>
                <View style={{ gap: 14 }}>
                  <View style={styles.rowBetween}>
                    <View style={[styles.stepPill, { borderColor: c.border, backgroundColor: c.card }]}>
                      <T variant="small" color={c.primary} style={{ fontFamily: F.bold, fontSize: 12 }}>
                        {t('obStepOf', { x: blockerSub + 1, n: 5 })}
                      </T>
                    </View>
                    {(blockerSub === 0 && perms.notifications) ||
                    (blockerSub === 2 && perms.overlay) ||
                    (blockerSub === 3 && perms.accessibility) ||
                    (blockerSub === 4 && perms.batteryIgnored) ? (
                      <View style={[styles.donePill, { backgroundColor: c.card, borderColor: c.sage }]}>
                        <Feather name="check" size={14} color={c.sage} />
                        <T variant="small" color={c.sage} style={{ fontFamily: F.bold, fontSize: 12 }}>
                          {t('obDone')}
                        </T>
                      </View>
                    ) : null}
                  </View>

                  <T variant="display" style={{ fontSize: 26, lineHeight: 34 }}>
                    {blockerSub === 0
                      ? t('obNotifTitle')
                      : blockerSub === 1
                        ? t('obRestrictedTitle')
                        : blockerSub === 2
                          ? t('obOverlayTitle')
                          : blockerSub === 3
                            ? t('obA11yTitle')
                            : t('obBatteryTitle')}
                  </T>
                  <T variant="small" style={{ lineHeight: 20 }}>
                    {blockerSub === 0
                      ? t('obNotifBody')
                      : blockerSub === 1
                        ? t('obRestrictedBody')
                        : blockerSub === 2
                          ? t('obOverlayBody')
                          : blockerSub === 3
                            ? t('obA11yBody')
                            : t('obBatteryBody')}
                  </T>

                  {/* Curated Visual Tap Guide */}
                  <SettingsVisualGuide step={blockerSub as 0 | 1 | 2 | 3 | 4} />

                  {/* Android 13+ Restricted Settings rescue if Accessibility is still off after returning */}
                  {blockerSub === 3 && triedA11y && !perms.accessibility ? (
                    <Card style={{ gap: 10, borderColor: c.primary }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                        <Feather name="alert-circle" size={16} color={c.primary} />
                        <T variant="small" color={c.foreground} style={{ fontFamily: F.bold, flex: 1 }}>
                          {t('obGreyedOutTitle')}
                        </T>
                      </View>
                      <T variant="small">{t('obGreyedOutBody')}</T>
                      <Btn
                        testID="ob-a11y-open-appinfo"
                        kind="outline"
                        label={t('obOpenAppInfo')}
                        onPress={() => { void WaqtGuard.openAppInfo(); }}
                      />
                    </Card>
                  ) : null}
                </View>

                <View style={{ gap: 10 }}>
                  {blockerSub === 0 ? (
                    <Btn
                      testID="ob-grant-notif"
                      label={perms.notifications ? t('obContinue') : t('obAllowNotif')}
                      onPress={() => {
                        if (perms.notifications) {
                          setBlockerSub(1);
                          return;
                        }
                        WaqtGuard.requestNotificationPermission()
                          .then(() => refreshPerms())
                          .finally(() => setBlockerSub(1));
                      }}
                    />
                  ) : null}

                  {blockerSub === 1 ? (
                    <>
                      <Btn
                        testID="ob-open-appinfo"
                        label={t('obOpenAppInfo')}
                        onPress={() => { void WaqtGuard.openAppInfo(); }}
                      />
                      <Btn
                        testID="ob-restricted-next"
                        kind="outline"
                        label={t('obNextStep')}
                        onPress={() => setBlockerSub(2)}
                      />
                    </>
                  ) : null}

                  {blockerSub === 2 ? (
                    <>
                      <Btn
                        testID="ob-open-overlay"
                        label={perms.overlay ? t('obContinue') : t('obOpenOverlay')}
                        onPress={() => {
                          if (perms.overlay) {
                            setBlockerSub(3);
                          } else {
                            void WaqtGuard.openOverlaySettings();
                          }
                        }}
                      />
                      {!perms.overlay ? (
                        <Btn kind="ghost" label={t('obSkipForNow')} onPress={() => setBlockerSub(3)} />
                      ) : null}
                    </>
                  ) : null}

                  {blockerSub === 3 ? (
                    <>
                      <Btn
                        testID="ob-open-a11y"
                        label={perms.accessibility ? t('obContinue') : t('obOpenA11y')}
                        onPress={() => {
                          if (perms.accessibility) {
                            setBlockerSub(4);
                          } else {
                            setTriedA11y(true);
                            void WaqtGuard.openAccessibilitySettings();
                          }
                        }}
                      />
                      {!perms.accessibility ? (
                        <Btn kind="ghost" label={t('obSkipForNow')} onPress={() => setBlockerSub(4)} />
                      ) : null}
                    </>
                  ) : null}

                  {blockerSub === 4 ? (
                    <>
                      <Btn
                        testID="ob-open-battery"
                        label={perms.batteryIgnored ? t('obContinue') : t('obOpenBattery')}
                        onPress={() => {
                          if (perms.batteryIgnored) {
                            setBlockerSub(5);
                          } else {
                            void WaqtGuard.openBatterySettings();
                          }
                        }}
                      />
                      {!perms.batteryIgnored ? (
                        <Btn kind="ghost" label={t('obSkipForNow')} onPress={() => setBlockerSub(5)} />
                      ) : null}
                    </>
                  ) : null}
                </View>
              </>
            ) : (
              /* Sub-step 5: Ready & Test it now */
              <>
                <View style={{ gap: 16 }}>
                  <View style={{ alignItems: 'center', gap: 10, paddingTop: 12 }}>
                    <View style={[styles.emblemCore, { backgroundColor: c.card, borderColor: perms.overlay && perms.accessibility ? c.sage : c.border }]}>
                      <Feather
                        name={perms.overlay && perms.accessibility ? 'check' : 'shield'}
                        size={30}
                        color={perms.overlay && perms.accessibility ? c.sage : c.primary}
                      />
                    </View>
                    <T variant="display" style={{ fontSize: 28, textAlign: 'center' }}>
                      {perms.overlay && perms.accessibility ? t('obReadyTitle') : t('obAlmostReadyTitle')}
                    </T>
                    <T variant="small" style={{ textAlign: 'center', lineHeight: 20 }}>
                      {perms.overlay && perms.accessibility ? t('obReadyBody') : t('obAlmostReadyBody')}
                    </T>
                  </View>

                  <Card style={{ gap: 10 }}>
                    <CheckRow label={t('obNotifTitle')} done={perms.notifications} />
                    <CheckRow label={t('obOverlayTitle')} done={perms.overlay} />
                    <CheckRow label={t('obA11yTitle')} done={perms.accessibility} />
                    <CheckRow label={t('obBatteryTitle')} done={perms.batteryIgnored} />
                  </Card>

                  {testScheduled ? (
                    <T variant="small" color={c.primary} style={{ textAlign: 'center', fontFamily: F.medium }}>
                      {t('obTestScheduled')}
                    </T>
                  ) : null}
                </View>

                <View style={{ gap: 10 }}>
                  {perms.overlay && perms.accessibility ? (
                    <Btn
                      testID="ob-test-now"
                      kind="outline"
                      label={t('obTestNow')}
                      onPress={() => {
                        WaqtGuard.scheduleTestAdhan(10, t('prayerTimeLabel'))
                          .then(() => {
                            haptic.success();
                            setTestScheduled(true);
                          })
                          .catch(() => {});
                      }}
                    />
                  ) : null}
                  <Btn testID="ob-finish" label={t('obEnterApp')} onPress={finish} />
                </View>
              </>
            )}
          </FadeIn>
        ) : null}

        {/* STEP 5B (WEB / iOS / EXPO GO): HONEST PLATFORM SCREEN */}
        {currentStep === 'platform' ? (
          <FadeIn key="ob-platform" style={{ flex: 1, gap: 18, justifyContent: 'space-between' }}>
            <View style={{ gap: 16, paddingTop: 12 }}>
              <View style={[styles.emblemCore, { backgroundColor: c.card, borderColor: c.border, alignSelf: 'center' }]}>
                <Feather name="smartphone" size={28} color={c.primary} />
              </View>
              <T variant="display" style={{ fontSize: 28, lineHeight: 36, textAlign: 'center' }}>
                {t('webSimTitle')}
              </T>
              <T variant="small" style={{ textAlign: 'center', lineHeight: 21 }}>
                {t('webSimBody')}
              </T>
              {canOfferApk ? (
                <Btn
                  testID="ob-download-apk"
                  kind="outline"
                  label={t('downloadApk')}
                  icon={<Feather name="download" size={16} color={c.foreground} />}
                  onPress={() => {
                    haptic.tap();
                    if (Platform.OS === 'web' && typeof window !== 'undefined') {
                      window.open(APK_URL, '_blank', 'noopener,noreferrer');
                    } else {
                      void Linking.openURL(APK_URL);
                    }
                  }}
                />
              ) : null}
            </View>

            <Btn testID="ob-finish-web" label={t('obEnterApp')} onPress={finish} />
          </FadeIn>
        ) : null}
      </ScrollView>
    </View>
  );
}

function PromiseRow({ icon, title, body }: { icon: keyof typeof Feather.glyphMap; title: string; body: string }) {
  const c = useColors();
  return (
    <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14 }}>
      <View style={[styles.iconBadge, { backgroundColor: c.primarySoft }]}>
        <Feather name={icon} size={16} color={c.primary} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <T style={{ fontFamily: F.medium }}>{title}</T>
        <T variant="small">{body}</T>
      </View>
    </Card>
  );
}

function ThemePreviewCard({ mode, title, active, onPress }: { mode: Theme; title: string; active: boolean; onPress: () => void }) {
  const c = useColors();
  const isDark = mode === 'dark';
  const bg = isDark ? '#0A0A0C' : '#F6F4EF';
  const card = isDark ? '#141418' : '#FFFFFF';
  const accent = isDark ? '#E8A85A' : '#A35812';
  const line = isDark ? '#2B2B32' : '#E2DDD3';
  return (
    <Pressable
      testID={`ob-theme-${mode}`}
      onPress={onPress}
      accessibilityRole="button"
      style={[
        styles.themeCard,
        {
          borderColor: active ? c.primary : c.border,
          borderWidth: active ? 2 : 1,
          backgroundColor: c.card,
        },
      ]}
    >
      <View style={[styles.themeMock, { backgroundColor: bg, borderColor: line }]}>
        <View style={[styles.themeMockBar, { backgroundColor: card, borderColor: line }]}>
          <View style={[styles.themeMockDot, { backgroundColor: accent }]} />
          <View style={[styles.themeMockLine, { backgroundColor: line }]} />
        </View>
        <View style={[styles.themeMockBtn, { backgroundColor: accent }]} />
      </View>
      <View style={styles.rowBetween}>
        <T variant="small" color={c.foreground} style={{ fontFamily: F.medium }}>{title}</T>
        {active ? <Feather name="check" size={15} color={c.primary} /> : null}
      </View>
    </Pressable>
  );
}

function SettingsVisualGuide({ step }: { step: 0 | 1 | 2 | 3 | 4 }) {
  const c = useColors();
  const { t } = useApp();
  return (
    <View style={[styles.visualCard, { backgroundColor: c.card, borderColor: c.border }]}>
      <View style={styles.visualHeader}>
        <Feather name="settings" size={14} color={c.mutedForeground} />
        <T variant="small" style={{ fontSize: 12 }}>{t('obAndroidSettings')}</T>
        <View style={{ flex: 1 }} />
        {step === 1 ? (
          <View style={[styles.menuHighlight, { borderColor: c.primary, backgroundColor: c.primarySoft }]}>
            <Feather name="more-vertical" size={14} color={c.primary} />
          </View>
        ) : null}
      </View>

      <View style={[styles.visualRow, { borderColor: c.primary, backgroundColor: c.primarySoft }]}>
        <View style={{ flex: 1, gap: 2 }}>
          <T variant="small" color={c.foreground} style={{ fontFamily: F.bold }}>
            {step === 0
              ? t('obVisualNotif')
              : step === 1
                ? t('obVisualRestricted')
                : step === 2
                  ? t('obVisualOverlay')
                  : step === 3
                    ? t('obVisualA11y')
                    : t('obVisualBattery')}
          </T>
          <T variant="small" style={{ fontSize: 12 }}>waqt.</T>
        </View>
        <View style={[styles.fakeToggle, { backgroundColor: c.primary }]}>
          <View style={[styles.fakeKnob, { backgroundColor: c.primaryForeground }]} />
        </View>
      </View>
    </View>
  );
}

function CheckRow({ label, done }: { label: string; done: boolean }) {
  const c = useColors();
  return (
    <View style={styles.rowBetween}>
      <T variant="small" color={c.foreground}>{label}</T>
      <Feather name={done ? 'check-circle' : 'circle'} size={16} color={done ? c.sage : c.faint} />
    </View>
  );
}

const styles = StyleSheet.create({
  topBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, gap: 12 },
  topBtn: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  progressTrack: { flex: 1, flexDirection: 'row', gap: 6, alignItems: 'center', maxWidth: 200 },
  progressDot: { height: 4, borderRadius: 2 },
  emblemWrap: { width: 88, height: 88, alignItems: 'center', justifyContent: 'center' },
  emblemHalo: { position: 'absolute', width: 88, height: 88, borderRadius: 44 },
  emblemCore: { width: 72, height: 72, borderRadius: 36, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  iconBadge: { width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  langGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  langCard: { width: '48%', minHeight: 52, borderRadius: 14, borderWidth: 1, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  themeRow: { flexDirection: 'row', gap: 12 },
  themeCard: { flex: 1, borderRadius: 16, padding: 12, gap: 10 },
  themeMock: { height: 74, borderRadius: 10, borderWidth: 1, padding: 8, justifyContent: 'space-between' },
  themeMockBar: { flexDirection: 'row', alignItems: 'center', gap: 6, padding: 6, borderRadius: 6, borderWidth: 1 },
  themeMockDot: { width: 8, height: 8, borderRadius: 4 },
  themeMockLine: { flex: 1, height: 4, borderRadius: 2 },
  themeMockBtn: { height: 14, borderRadius: 7, width: '65%', alignSelf: 'center' },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  input: { minHeight: 46, borderWidth: 1, borderRadius: 14, paddingHorizontal: 12, fontSize: 15 },
  appGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  appTile: { width: '48%', minHeight: 48, borderRadius: 14, borderWidth: 1, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 8 },
  stepPill: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 5 },
  donePill: { flexDirection: 'row', alignItems: 'center', gap: 4, borderWidth: 1, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 },
  visualCard: { borderRadius: 16, borderWidth: 1, padding: 14, gap: 12 },
  visualHeader: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  menuHighlight: { width: 28, height: 28, borderRadius: 14, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  visualRow: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 12, borderWidth: 1, padding: 12 },
  fakeToggle: { width: 40, height: 24, borderRadius: 12, padding: 3, alignItems: 'flex-end', justifyContent: 'center' },
  fakeKnob: { width: 18, height: 18, borderRadius: 9 },
});
