import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, AppState, Easing, Platform, Pressable, ScrollView, StyleSheet, Switch, TextInput, View } from 'react-native';
import { Feather, MaterialCommunityIcons } from '@expo/vector-icons';
import * as Linking from 'expo-linking';
import { router, useLocalSearchParams } from 'expo-router';
import { Gender, Theme, useApp } from '@/context/AppContext';
import { useColors } from '@/hooks/useColors';
import { useLocationSync } from '@/hooks/useLocationSync';
import { CITY_PRESETS, inferMethodForCoords } from '@/lib/cities';
import { Lang, LANG_NAMES, type AnyKey } from '@/lib/i18n';
import { APK_URL } from '@/lib/links';
import { hasNativeAndroidGuard, syncNativeGuard, WaqtGuard, type WaqtGuardPermissions } from '@/lib/nativeGuard';
import { METHOD_SHORT, METHODS } from '@/lib/prayer';
import { haptic } from '@/lib/haptics';
import { Btn, Chip, dirProps, F, FadeIn, IconBadge, ND, Segmented, SectionCard, T, Tag, useWebInsets, type Tone } from '@/components/ui';
import { AmbientGlow, LocationNotice } from '@/components/prayer';
import { BrandMark } from '@/components/brand/BrandMark';
import { Spotlight, useReduceMotion, type ViewHandle } from '@/components/Spotlight';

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
type BKey = 'notif' | 'restricted' | 'overlay' | 'a11y' | 'battery' | 'alarm' | 'ready';

type BMeta = {
  title: AnyKey; body: AnyKey; icon: string; tone: Tone;
  spot: AnyKey; hint: AnyKey | ''; visual: AnyKey;
};
const BLOCKER_META: Record<Exclude<BKey, 'ready'>, BMeta> = {
  notif: { title: 'obNotifTitle', body: 'obNotifBody', icon: 'bell', tone: 'gold', spot: 'obSpotNotif', hint: '', visual: 'obVisualNotif' },
  restricted: { title: 'obRestrictedTitle', body: 'obRestrictedBody', icon: 'unlock', tone: 'amber', spot: 'obSpotAppInfo', hint: 'obHintRestricted', visual: 'obVisualRestricted' },
  overlay: { title: 'obOverlayTitle', body: 'obOverlayBody', icon: 'layers', tone: 'gold', spot: 'obSpotOverlay', hint: 'obHintOverlay', visual: 'obVisualOverlay' },
  a11y: { title: 'obA11yTitle', body: 'obA11yBody', icon: 'eye-off', tone: 'moon', spot: 'obSpotA11y', hint: 'obHintA11y', visual: 'obVisualA11y' },
  battery: { title: 'obBatteryTitle', body: 'obBatteryBody', icon: 'battery-charging', tone: 'sage', spot: 'obSpotBattery', hint: 'obHintBattery', visual: 'obVisualBattery' },
  alarm: { title: 'obAlarmTitle', body: 'obAlarmBody', icon: 'clock', tone: 'gold', spot: 'obSpotAlarm', hint: 'obHintAlarm', visual: 'obVisualAlarm' },
};

export default function OnboardingScreen() {
  const c = useColors();
  const { step: initialStep } = useLocalSearchParams<{ step?: string }>();
  const { t, settings, updateSettings, setRestMode, isRTL } = useApp();
  const { top, bottom } = useWebInsets();
  const loc = useLocationSync();
  const nativeGuard = hasNativeAndroidGuard();
  const reduce = useReduceMotion();

  const steps: MainStep[] = nativeGuard
    ? ['welcome', 'appearance', 'location', 'apps', 'blocker']
    : ['welcome', 'appearance', 'location', 'platform'];

  const startIndex = initialStep === 'blocker' && nativeGuard ? steps.indexOf('blocker') : 0;
  const [stepIdx, setStepIdx] = useState(startIndex >= 0 ? startIndex : 0);
  const [blockerSub, setBlockerSub] = useState(0);
  const [triedA11y, setTriedA11y] = useState(false);
  const [testScheduled, setTestScheduled] = useState(false);
  const [alarmNeeded, setAlarmNeeded] = useState(false);
  const [exactAlarm, setExactAlarm] = useState(true);
  const [spotDone, setSpotDone] = useState<Partial<Record<BKey, boolean>>>({});
  const [celebrate, setCelebrate] = useState<BKey | null>(null);
  const launchedRef = useRef<BKey | null>(null);
  const advanceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const targetRef = useRef<ViewHandle>(null);

  const [perms, setPerms] = useState<WaqtGuardPermissions>({
    notifications: false,
    overlay: false,
    accessibility: false,
    batteryIgnored: false,
    debugForceUntil: 0,
    lastSyncedAt: 0,
  });

  const bKeys: BKey[] = ['notif', 'restricted', 'overlay', 'a11y', 'battery', ...(alarmNeeded ? (['alarm'] as BKey[]) : []), 'ready'];
  const bKey: BKey = bKeys[Math.min(blockerSub, bKeys.length - 1)];
  const bTotal = bKeys.length - 1;

  const refreshPerms = useCallback(() => {
    if (!nativeGuard) return;
    WaqtGuard.getPermissions().then(setPerms).catch(() => {});
    WaqtGuard.getReminderState().then((r) => {
      setExactAlarm(r.exactAlarm);
      // Exact alarms need a user grant on Android 12+ only. Once shown, keep the step so it can show its check.
      if (Platform.OS === 'android' && Number(Platform.Version) >= 31 && !r.exactAlarm) setAlarmNeeded(true);
    }).catch(() => {});
  }, [nativeGuard]);

  useEffect(() => {
    refreshPerms();
    if (!nativeGuard) return;
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') {
        WaqtGuard.dismissSettingsHint().catch(() => {});
        refreshPerms();
      }
    });
    return () => sub.remove();
  }, [nativeGuard, refreshPerms]);

  useEffect(() => () => { if (advanceTimer.current) clearTimeout(advanceTimer.current); }, []);

  const isDone = (k: BKey): boolean => {
    switch (k) {
      case 'notif': return perms.notifications;
      case 'overlay': return perms.overlay;
      case 'a11y': return perms.accessibility;
      case 'battery': return perms.batteryIgnored;
      case 'alarm': return exactAlarm;
      default: return false;
    }
  };

  // Back from Android Settings with the setting granted: show a check, then move on.
  useEffect(() => {
    if (steps[stepIdx] !== 'blocker') return;
    const k = bKeys[blockerSub];
    if (launchedRef.current === k && isDone(k)) {
      launchedRef.current = null;
      haptic.success();
      setCelebrate(k);
      if (advanceTimer.current) clearTimeout(advanceTimer.current);
      advanceTimer.current = setTimeout(() => {
        setCelebrate(null);
        setBlockerSub((s) => s + 1);
      }, reduce ? 500 : 1000);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [perms, exactAlarm, blockerSub, stepIdx]);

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

  // Gentle breathing halo for the welcome mark (the one looping element; static under reduced motion)
  const breathe = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (reduce) { breathe.setValue(0.5); return; }
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(breathe, { toValue: 1, duration: 3000, easing: Easing.inOut(Easing.sin), useNativeDriver: ND }),
      Animated.timing(breathe, { toValue: 0, duration: 3000, easing: Easing.inOut(Easing.sin), useNativeDriver: ND }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [breathe, reduce]);

  const currentStep = steps[stepIdx] ?? 'welcome';

  const finish = () => {
    haptic.success();
    WaqtGuard.dismissSettingsHint().catch(() => {});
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
      setBlockerSub((s) => s - 1);
      return;
    }
    if (stepIdx > 0) {
      setStepIdx((i) => i - 1);
    } else if (settings.onboarded) {
      router.replace('/(tabs)');
    }
  };

  const nextSub = () => setBlockerSub((s) => Math.min(s + 1, bKeys.length - 1));

  /** Open an Android Settings page: hide the coach mark, remember what we launched, hint only if overlay is already granted. */
  const launch = (k: Exclude<BKey, 'ready'>, open: () => Promise<void>) => {
    launchedRef.current = k;
    setSpotDone((s) => ({ ...s, [k]: true }));
    const meta = BLOCKER_META[k];
    if (perms.overlay && meta.hint) {
      WaqtGuard.showSettingsHint(t(meta.hint), 25, settings.theme).catch(() => {});
    }
    void open().catch(() => {});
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
  const ready = perms.overlay && perms.accessibility;
  const showSpot = currentStep === 'blocker' && bKey !== 'ready' && !isDone(bKey) && !spotDone[bKey] && !celebrate;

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
          <T variant="small" color={c.textSoft} style={{ fontFamily: F.medium }}>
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
            <View style={{ gap: 14, alignItems: 'center', paddingTop: 10 }}>
              <Animated.View
                style={{
                  width: 100, height: 100, alignItems: 'center', justifyContent: 'center',
                  opacity: breathe.interpolate({ inputRange: [0, 1], outputRange: [0.8, 1] }),
                  transform: [{ scale: breathe.interpolate({ inputRange: [0, 1], outputRange: [0.94, 1.08] }) }],
                }}
              >
                <View style={{ transform: [{ scale: 1 }] }}>
                  <BrandMark size="lg" halo />
                </View>
              </Animated.View>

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

            <SectionCard tone="gold" style={{ gap: 14 }}>
              <PromiseRow tone="gold" icon="pause-circle" title={t('obPromise1Title')} body={t('obPromise1Body')} />
              <Divider />
              <PromiseRow tone="sage" icon="lock" title={t('obPromise2Title')} body={t('obPromise2Body')} />
              <Divider />
              <PromiseRow tone="moon" icon="heart" title={t('obPromise3Title')} body={t('obPromise3Body')} />
            </SectionCard>

          </FadeIn>
        ) : null}

        {/* STEP 2: LANGUAGE & LOOK */}
        {currentStep === 'appearance' ? (
          <FadeIn key="ob-appearance" style={{ flex: 1, gap: 18, justifyContent: 'space-between' }}>
            <View style={{ gap: 18 }}>
              <View style={{ gap: 6 }}>
                <T variant="display" style={{ fontSize: 28, lineHeight: 36 }}>{t('obAppearanceTitle')}</T>
                <T variant="small" style={{ lineHeight: 20 }}>{t('obAppearanceSub')}</T>
              </View>

              <SectionCard tone="moon" icon="globe" title={t('language')}>
                <View style={styles.wrap}>
                  {(Object.keys(LANG_NAMES) as Lang[]).map((l) => (
                    <Chip
                      key={l}
                      testID={`ob-lang-${l}`}
                      label={LANG_NAMES[l]}
                      active={settings.lang === l}
                      onPress={() => updateSettings({ lang: l })}
                    />
                  ))}
                </View>
              </SectionCard>

              <SectionCard tone="gold" icon="sun" title={t('theme')}>
                <View style={styles.themeRow}>
                  <LookTile
                    mode="dark"
                    title={t('themeDark')}
                    active={settings.theme === 'dark'}
                    onPress={() => { haptic.tap(); updateSettings({ theme: 'dark' }); }}
                  />
                  <LookTile
                    mode="light"
                    title={t('themeLight')}
                    active={settings.theme === 'light'}
                    onPress={() => { haptic.tap(); updateSettings({ theme: 'light' }); }}
                  />
                </View>
              </SectionCard>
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

              <SectionCard tone="gold" icon="map-pin" title={t('location')}>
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
                    icon={<Feather name="navigation" size={14} color={c.primaryForeground} />}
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
              </SectionCard>

              <SectionCard tone="moon" icon="user" title={t('identity')}>
                <T variant="small" color={c.foreground} style={{ fontFamily: F.medium }}>{t('nameOptional')}</T>
                <TextInput
                  testID="ob-name-input"
                  value={settings.name}
                  onChangeText={(name) => updateSettings({ name })}
                  placeholder={t('namePlaceholder')}
                  placeholderTextColor={c.textSoft}
                  maxLength={40}
                  style={[
                    styles.input,
                    {
                      color: c.foreground,
                      borderColor: c.faint,
                      backgroundColor: c.secondary,
                      fontFamily: isRTL ? F.arabic : F.body,
                      textAlign: isRTL ? 'right' : 'left',
                    },
                  ]}
                />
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
              </SectionCard>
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

              <SectionCard tone="gold" style={{ gap: 4 }}>
                {APPS.map((app, i) => {
                  const active = settings.blockedApps.includes(app.name);
                  return (
                    <View key={app.name}>
                      {i > 0 ? <Divider /> : null}
                      <Pressable
                        testID={`ob-app-${app.name}`}
                        onPress={() => toggleApp(app.name)}
                        accessibilityRole="switch"
                        accessibilityLabel={app.name}
                        accessibilityState={{ checked: active }}
                        style={[styles.appRow, { flexDirection: 'row' }]}
                      >
                        <MaterialCommunityIcons name={app.icon} size={22} color={active ? c.primaryText : c.textSoft} />
                        <T style={{ flex: 1, fontFamily: F.medium }}>{app.name}</T>
                        <Switch
                          value={active}
                          onValueChange={() => toggleApp(app.name)}
                          trackColor={{ true: c.primary, false: c.input }}
                          thumbColor={c.foreground}
                          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                          style={{ minHeight: 44, minWidth: 52 }}
                        />
                      </Pressable>
                    </View>
                  );
                })}
              </SectionCard>

              <Tag tone="moon" icon="smartphone" label={t('webSimTitle')} />
              <T variant="small" style={{ lineHeight: 19 }}>{t('blockedNote')}</T>
            </View>

            <Btn testID="ob-apps-next" label={t('obContinue')} onPress={goNext} />
          </FadeIn>
        ) : null}

        {/* STEP 5A (ANDROID GUARD ONLY): GUIDED BLOCKER SETUP WITH SPOTLIGHT */}
        {currentStep === 'blocker' ? (
          <FadeIn key={`ob-blocker-${bKey}`} style={{ flex: 1, gap: 16, justifyContent: 'space-between' }}>
            {bKey !== 'ready' ? (
              <>
                <View style={{ gap: 14 }}>
                  <View style={styles.rowBetween}>
                    <View style={[styles.stepPill, { borderColor: c.border, backgroundColor: c.card }]}>
                      <T variant="small" color={c.primaryText} style={{ fontFamily: F.bold, fontSize: 12 }}>
                        {t('obStepOf', { x: blockerSub + 1, n: bTotal })}
                      </T>
                    </View>
                    {isDone(bKey) ? (
                      <View style={[styles.donePill, { backgroundColor: c.card, borderColor: c.sage }]}>
                        <Feather name="check" size={14} color={c.sage} />
                        <T variant="small" color={c.sage} style={{ fontFamily: F.bold, fontSize: 12 }}>
                          {t('obDone')}
                        </T>
                      </View>
                    ) : null}
                  </View>

                  <SectionCard tone={BLOCKER_META[bKey].tone} style={{ gap: 14 }} testID={`ob-step-${bKey}`}>
                    <View style={{ alignItems: 'center' }}>
                      {celebrate === bKey ? (
                        <CheckBurst reduce={reduce} />
                      ) : (
                        <IconBadge tone={BLOCKER_META[bKey].tone} icon={BLOCKER_META[bKey].icon} size={72} />
                      )}
                    </View>
                    <T variant="display" style={{ fontSize: 26, lineHeight: 34 }}>{t(BLOCKER_META[bKey].title)}</T>
                    <T variant="small" style={{ lineHeight: 20 }}>{t(BLOCKER_META[bKey].body)}</T>
                    <SettingsVisualGuide step={bKey} />
                  </SectionCard>

                  {bKey === 'a11y' ? (
                    <SectionCard tone="moon" icon="shield" title={t('privacy')} testID="ob-a11y-proof">
                      <T variant="small">{t('obA11yProof')}</T>
                    </SectionCard>
                  ) : null}

                  {/* Android 13+ Restricted Settings rescue if Accessibility is still off after returning */}
                  {bKey === 'a11y' && triedA11y && !perms.accessibility ? (
                    <SectionCard tone="amber" icon="alert-circle" title={t('obGreyedOutTitle')}>
                      <T variant="small">{t('obGreyedOutBody')}</T>
                      <Btn
                        testID="ob-a11y-open-appinfo"
                        kind="outline"
                        label={t('obOpenAppInfo')}
                        onPress={() => { void WaqtGuard.openAppInfo(); }}
                      />
                    </SectionCard>
                  ) : null}
                </View>

                <View style={{ gap: 10 }}>
                  {bKey === 'notif' ? (
                    <View ref={targetRef} collapsable={false}>
                      <Btn
                        testID="ob-grant-notif"
                        label={perms.notifications ? t('obContinue') : t('obAllowNotif')}
                        onPress={() => {
                          setSpotDone((s) => ({ ...s, notif: true }));
                          if (perms.notifications) {
                            nextSub();
                            return;
                          }
                          WaqtGuard.requestNotificationPermission()
                            .then(() => refreshPerms())
                            .finally(() => nextSub());
                        }}
                      />
                    </View>
                  ) : null}

                  {bKey === 'restricted' ? (
                    <>
                      <View ref={targetRef} collapsable={false}>
                        <Btn
                          testID="ob-open-appinfo"
                          label={t('obOpenAppInfo')}
                          onPress={() => launch('restricted', () => WaqtGuard.openAppInfo())}
                        />
                      </View>
                      <Btn testID="ob-restricted-next" kind="outline" label={t('obNextStep')} onPress={nextSub} />
                    </>
                  ) : null}

                  {bKey === 'overlay' ? (
                    <>
                      <View ref={targetRef} collapsable={false}>
                        <Btn
                          testID="ob-open-overlay"
                          label={perms.overlay ? t('obContinue') : t('obOpenOverlay')}
                          onPress={() => {
                            if (perms.overlay) nextSub();
                            else launch('overlay', () => WaqtGuard.openOverlaySettings());
                          }}
                        />
                      </View>
                      {!perms.overlay ? <Btn kind="ghost" label={t('obSkipForNow')} onPress={nextSub} /> : null}
                    </>
                  ) : null}

                  {bKey === 'a11y' ? (
                    <>
                      <View ref={targetRef} collapsable={false}>
                        <Btn
                          testID="ob-open-a11y"
                          label={perms.accessibility ? t('obContinue') : t('obOpenA11y')}
                          onPress={() => {
                            if (perms.accessibility) {
                              nextSub();
                            } else {
                              setTriedA11y(true);
                              launch('a11y', () => WaqtGuard.openAccessibilitySettings());
                            }
                          }}
                        />
                      </View>
                      {!perms.accessibility ? <Btn kind="ghost" label={t('obSkipForNow')} onPress={nextSub} /> : null}
                    </>
                  ) : null}

                  {bKey === 'battery' ? (
                    <>
                      <View ref={targetRef} collapsable={false}>
                        <Btn
                          testID="ob-open-battery"
                          label={perms.batteryIgnored ? t('obContinue') : t('obOpenBattery')}
                          onPress={() => {
                            if (perms.batteryIgnored) nextSub();
                            else launch('battery', () => WaqtGuard.openBatterySettings());
                          }}
                        />
                      </View>
                      {!perms.batteryIgnored ? <Btn kind="ghost" label={t('obSkipForNow')} onPress={nextSub} /> : null}
                    </>
                  ) : null}

                  {bKey === 'alarm' ? (
                    <>
                      <View ref={targetRef} collapsable={false}>
                        <Btn
                          testID="ob-open-alarm"
                          label={exactAlarm ? t('obContinue') : t('obOpenAlarm')}
                          onPress={() => {
                            if (exactAlarm) nextSub();
                            else launch('alarm', () => WaqtGuard.openExactAlarmSettings());
                          }}
                        />
                      </View>
                      {!exactAlarm ? <Btn kind="ghost" label={t('obSkipForNow')} onPress={nextSub} /> : null}
                    </>
                  ) : null}
                </View>
              </>
            ) : (
              /* Last sub-step: ready & test it now */
              <>
                <View style={{ gap: 16 }}>
                  <View style={{ alignItems: 'center', gap: 10, paddingTop: 12 }}>
                    <IconBadge tone={ready ? 'sage' : 'gold'} icon={ready ? 'check' : 'shield'} size={72} />
                    <T variant="display" style={{ fontSize: 28, textAlign: 'center' }}>
                      {ready ? t('obReadyTitle') : t('obAlmostReadyTitle')}
                    </T>
                    <T variant="small" style={{ textAlign: 'center', lineHeight: 20 }}>
                      {ready ? t('obReadyBody') : t('obAlmostReadyBody')}
                    </T>
                  </View>

                  <SectionCard tone={ready ? 'sage' : 'plain'} style={{ gap: 10 }}>
                    <CheckRow label={t('obNotifTitle')} done={perms.notifications} />
                    <CheckRow label={t('obOverlayTitle')} done={perms.overlay} />
                    <CheckRow label={t('obA11yTitle')} done={perms.accessibility} />
                    <CheckRow label={t('obBatteryTitle')} done={perms.batteryIgnored} />
                    {alarmNeeded ? <CheckRow label={t('obAlarmTitle')} done={exactAlarm} /> : null}
                  </SectionCard>

                  {testScheduled ? (
                    <T variant="small" color={c.primaryText} style={{ textAlign: 'center', fontFamily: F.medium }}>
                      {t('obTestScheduled')}
                    </T>
                  ) : null}
                </View>

                <View style={{ gap: 10 }}>
                  {ready ? (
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
              <View style={{ alignItems: 'center' }}>
                <IconBadge tone="moon" icon="smartphone" size={72} />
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
      {currentStep === 'welcome' ? (
        <View style={{ gap: 10, paddingHorizontal: 20, paddingTop: 10, paddingBottom: bottom + 12 }}>
          <Btn testID="ob-start" label={t('obContinue')} onPress={goNext} />
          <T variant="small" style={{ textAlign: 'center', fontSize: 12 }}>
            {t('obPrivacyLine')}
          </T>
        </View>
      ) : null}

      {/* Coach mark: rings the exact button that opens the Android Settings page. */}
      <Spotlight
        visible={showSpot}
        target={targetRef}
        label={bKey !== 'ready' ? t(BLOCKER_META[bKey].spot) : ''}
        nextLabel={t('obSpotGotIt')}
        onNext={() => { if (bKey !== 'ready') setSpotDone((s) => ({ ...s, [bKey]: true })); }}
        remeasureKey={bKey}
      />
    </View>
  );
}

function Divider() {
  const c = useColors();
  return <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: c.border }} />;
}

function PromiseRow({ icon, title, body, tone }: { icon: string; title: string; body: string; tone: Tone }) {
  const { isRTL } = useApp();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      <IconBadge tone={tone} icon={icon} />
      <View style={{ flex: 1, gap: 2 }}>
        <T style={{ fontFamily: F.medium }}>{title}</T>
        <T variant="small">{body}</T>
      </View>
    </View>
  );
}

/** Large look tile: icon badge, a small preview of the look, name, check when selected. */
function LookTile({ mode, title, active, onPress }: { mode: Theme; title: string; active: boolean; onPress: () => void }) {
  const c = useColors();
  const isDark = mode === 'dark';
  const bg = isDark ? '#080706' : '#F7F4EE';
  const card = isDark ? '#151412' : '#FCFBF8';
  const accent = isDark ? '#E9A954' : '#A8661C';
  const line = isDark ? '#2A251F' : '#E2DDD2';
  return (
    <Pressable
      testID={`ob-theme-${mode}`}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      style={[
        styles.themeCard,
        {
          borderColor: active ? c.primary : c.border,
          borderWidth: active ? 2 : 1,
          backgroundColor: active ? c.primarySoft : c.card,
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
        <IconBadge tone={isDark ? 'moon' : 'gold'} icon={isDark ? 'moon' : 'sun'} />
        <T variant="small" color={c.foreground} style={{ fontFamily: F.medium, flex: 1 }}>{title}</T>
        {active ? <Feather name="check-circle" size={18} color={c.primaryText} /> : null}
      </View>
    </Pressable>
  );
}

/** Success check shown briefly when a setting is granted after returning from Android Settings. */
function CheckBurst({ reduce }: { reduce: boolean }) {
  const c = useColors();
  const s = useRef(new Animated.Value(reduce ? 1 : 0.5)).current;
  useEffect(() => {
    if (reduce) return;
    Animated.spring(s, { toValue: 1, useNativeDriver: ND, damping: 9, stiffness: 140 }).start();
  }, [s, reduce]);
  return (
    <Animated.View
      testID="ob-check-burst"
      accessibilityLabel="✓"
      style={{
        width: 72, height: 72, borderRadius: 36, backgroundColor: c.badgeSage, borderWidth: 2, borderColor: c.sage,
        alignItems: 'center', justifyContent: 'center', transform: [{ scale: s }], opacity: s.interpolate({ inputRange: [0.5, 1], outputRange: [0.4, 1] }),
      }}
    >
      <Feather name="check" size={36} color={c.sage} />
    </Animated.View>
  );
}

function SettingsVisualGuide({ step }: { step: Exclude<BKey, 'ready'> }) {
  const c = useColors();
  const { t } = useApp();
  return (
    <View style={[styles.visualCard, { backgroundColor: c.background, borderColor: c.border }]}>
      <View style={styles.visualHeader}>
        <Feather name="settings" size={14} color={c.textSoft} />
        <T variant="small" style={{ fontSize: 12 }}>{t('obAndroidSettings')}</T>
        <View style={{ flex: 1 }} />
        {step === 'restricted' ? (
          <View style={[styles.menuHighlight, { borderColor: c.primary, backgroundColor: c.primarySoft }]}>
            <Feather name="more-vertical" size={14} color={c.primaryText} />
          </View>
        ) : null}
      </View>

      <View style={[styles.visualRow, { borderColor: c.primary, backgroundColor: c.primarySoft }]}>
        <View style={{ flex: 1, gap: 2 }}>
          <T variant="small" color={c.foreground} style={{ fontFamily: F.bold }}>{t(BLOCKER_META[step].visual)}</T>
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
    <View style={[styles.rowBetween, { minHeight: 30 }]}>
      <T variant="small" color={c.foreground}>{label}</T>
      <Feather name={done ? 'check-circle' : 'circle'} size={18} color={done ? c.sage : c.faint} />
    </View>
  );
}

const styles = StyleSheet.create({
  topBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, gap: 12 },
  topBtn: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  progressTrack: { flex: 1, flexDirection: 'row', gap: 6, alignItems: 'center', maxWidth: 200 },
  progressDot: { height: 4, borderRadius: 2 },
  themeRow: { flexDirection: 'row', gap: 12 },
  themeCard: { flex: 1, borderRadius: 18, padding: 12, gap: 12, minHeight: 44 },
  themeMock: { height: 84, borderRadius: 12, borderWidth: 1, padding: 8, justifyContent: 'space-between' },
  themeMockBar: { flexDirection: 'row', alignItems: 'center', gap: 6, padding: 6, borderRadius: 6, borderWidth: 1 },
  themeMockDot: { width: 8, height: 8, borderRadius: 4 },
  themeMockLine: { flex: 1, height: 4, borderRadius: 2 },
  themeMockBtn: { height: 14, borderRadius: 7, width: '65%', alignSelf: 'center' },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  // position relative: on web a static input paints under the card's absolute tint gradient.
  input: { position: 'relative', minHeight: 46, borderWidth: 1, borderRadius: 14, paddingHorizontal: 12, fontSize: 15 },
  appRow: { alignItems: 'center', gap: 12, minHeight: 52 },
  stepPill: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 5 },
  donePill: { flexDirection: 'row', alignItems: 'center', gap: 4, borderWidth: 1, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 },
  visualCard: { borderRadius: 16, borderWidth: 1, padding: 14, gap: 12 },
  visualHeader: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  menuHighlight: { width: 28, height: 28, borderRadius: 14, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  visualRow: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 12, borderWidth: 1, padding: 12 },
  fakeToggle: { width: 40, height: 24, borderRadius: 12, padding: 3, alignItems: 'flex-end', justifyContent: 'center' },
  fakeKnob: { width: 18, height: 18, borderRadius: 9 },
});
