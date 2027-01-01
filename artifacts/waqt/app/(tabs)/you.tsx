import React, { useCallback, useEffect, useState } from 'react';
import Constants from 'expo-constants';
import { AppState, Platform, Pressable, ScrollView, Share, StyleSheet, TextInput, View } from 'react-native';
import { Feather, MaterialCommunityIcons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { WEBSITE_URL } from '@/lib/links';
import { Gender, useApp } from '@/context/AppContext';
import { useColors } from '@/hooks/useColors';
import { useLocationSync } from '@/hooks/useLocationSync';
import { hasNativeAndroidGuard, syncNativeGuard, WaqtGuard, type ReminderState, type WaqtGuardPermissions } from '@/lib/nativeGuard';
import { Lang, LANG_NAMES } from '@/lib/i18n';
import { METHODS } from '@/lib/prayer';
import { haptic } from '@/lib/haptics';
import { Btn, Chip, F, IconBadge, SectionCard, Segmented, Sheet, SwitchRow, T, useWebInsets, type Tone } from '@/components/ui';
import { LocationNotice, MethodSheet, PRAYER_ICON } from '@/components/prayer';
import { PlatformNotice } from '@/components/PlatformNotice';
import { DevToolsSheet } from '@/components/DevTools';
import { BrandMark } from '@/components/brand/BrandMark';

const APPS = ['Instagram', 'TikTok', 'YouTube', 'X', 'Reddit', 'Snapchat', 'Threads', 'Discord', 'Netflix'];

function Section({ icon, tone, title, children, testID }: { icon: string; tone: Tone; title: string; children: React.ReactNode; testID?: string }) {
  return (
    <SectionCard tone={tone} icon={icon} title={title} testID={testID} style={{ gap: 14 }}>
      {children}
    </SectionCard>
  );
}

function Divider() {
  const c = useColors();
  return <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: c.border }} />;
}

export default function YouScreen() {
  const c = useColors();
  const { t, settings, devTools, updateDevTools, updateSettings, setRestMode, notes, addNote, deleteNote, clearAll, exportJSON, isRTL } = useApp();
  const { top, bottom } = useWebInsets();
  const loc = useLocationSync();
  const [methodOpen, setMethodOpen] = useState(false);
  const [clearOpen, setClearOpen] = useState(false);
  const [devOpen, setDevOpen] = useState(false);
  const [devToast, setDevToast] = useState(false);
  const [draft, setDraft] = useState('');
  const [exportState, setExportState] = useState<'idle' | 'done' | 'saved' | 'error'>('idle');
  const nativeGuard = hasNativeAndroidGuard();
  const [perms, setPerms] = useState<WaqtGuardPermissions>({
    notifications: false,
    overlay: false,
    usageAccess: false,
    batteryIgnored: false,
    debugForceUntil: 0,
    lastSyncedAt: 0,
  });

  const [reminders, setReminders] = useState<ReminderState | null>(null);
  const REMINDER_KEYS = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'] as const;

  const refreshPerms = useCallback(() => {
    if (!nativeGuard) return;
    WaqtGuard.getReminderState().then(setReminders).catch(() => {});
    WaqtGuard.getPermissions().then(setPerms).catch(() => {});
  }, [nativeGuard]);

  useEffect(() => {
    refreshPerms();
    if (!nativeGuard) return;
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') refreshPerms();
    });
    return () => sub.remove();
  }, [nativeGuard, refreshPerms]);

  useEffect(() => {
    syncNativeGuard(settings);
  }, [settings]);

  const setGender = (g: Gender) => {
    if (g !== 'sister' && settings.restMode) setRestMode(false);
    updateSettings({ gender: g });
  };

  const invite = async () => {
    try { await Share.share({ message: t('inviteMessage', { url: WEBSITE_URL }) }); } catch {}
  };

  const doSaveToDevice = async () => {
    try {
      const json = exportJSON();
      const name = `waqt-export-${new Date().toISOString().slice(0, 10)}.json`;
      const res = await WaqtGuard.saveJsonToDevice(name, json);
      if (res.saved) {
        setExportState('saved');
        haptic.success();
      }
    } catch {
      setExportState('error');
      haptic.warn();
    }
  };

  const doExport = async () => {
    try {
      const json = exportJSON();
      const name = `waqt-export-${new Date().toISOString().slice(0, 10)}.json`;
      if (Platform.OS === 'web') {
        const blob = new Blob([json], { type: 'application/json' });
        const href = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = href; a.download = name;
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(href), 1000);
        setExportState('done');
      } else {
        const [{ File, Paths }, sharing] = await Promise.all([
          import('expo-file-system'),
          import('expo-sharing'),
        ]);
        if (!(await sharing.isAvailableAsync())) throw new Error('File sharing unavailable');
        const file = new File(Paths.cache, name);
        try {
          file.create({ overwrite: true });
          file.write(json);
          await sharing.shareAsync(file.uri, {
            mimeType: 'application/json',
            UTI: 'public.json',
            dialogTitle: t('exportData'),
          });
          setExportState('done');
        } finally {
          if (file.exists) file.delete();
        }
      }
      haptic.success();
    } catch {
      setExportState('error');
      haptic.warn();
    }
  };

  const toggleApp = (a: string) => {
    const has = settings.blockedApps.includes(a);
    updateSettings({ blockedApps: has ? settings.blockedApps.filter((x) => x !== a) : [...settings.blockedApps, a] });
  };

  const blockerReady = perms.overlay && perms.usageAccess;
  const methodName = METHODS.find((m) => m.id === settings.method)?.name ?? `#${settings.method}`;
  const chev = isRTL ? 'chevron-left' : 'chevron-right';

  const onVersionLongPress = () => {
    haptic.soft();
    if (!devTools.enabled) {
      updateDevTools({ enabled: true });
      setDevToast(true);
      setTimeout(() => setDevToast(false), 2400);
    }
    setDevOpen(true);
  };

  const [youTab, setYouTab] = useState<'guard' | 'setup' | 'more'>('guard');
  const youTabLabels = settings.lang === 'ar'
    ? { guard: 'الحماية', setup: 'الإعدادات', more: 'المزيد' }
    : settings.lang === 'id'
      ? { guard: 'Penjaga', setup: 'Pengaturan', more: 'Lainnya' }
      : settings.lang === 'ms'
        ? { guard: 'Penjaga', setup: 'Tetapan', more: 'Lagi' }
        : { guard: 'Guard', setup: 'Setup', more: 'More' };

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <ScrollView contentContainerStyle={{ paddingTop: top + 8, paddingBottom: bottom + 78, paddingHorizontal: 16, gap: 12 }} showsVerticalScrollIndicator={false} bounces={false} keyboardShouldPersistTaps="handled">
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <BrandMark size="sm" />
          <T variant="display" style={{ fontSize: 26, lineHeight: 32, flexShrink: 1 }}>{t('youTitle')}</T>
        </View>

        <Segmented
          testID="you-tab-switcher"
          value={youTab}
          onChange={setYouTab}
          options={[
            { key: 'guard', label: youTabLabels.guard },
            { key: 'setup', label: youTabLabels.setup },
            { key: 'more', label: youTabLabels.more },
          ]}
        />

        {youTab === 'guard' ? (
          <>
            <Section icon="shield" tone="sage" title={t('sectionShield')} testID="section-shield">
          {nativeGuard ? (
            <>
              <Pressable
                testID="you-blocker-status"
                onPress={() => {
                  haptic.tap();
                  router.push({ pathname: '/onboarding', params: { step: 'blocker' } });
                }}
                accessibilityRole="button"
                style={[styles.statusBox, { borderColor: blockerReady ? c.sage : c.primary, backgroundColor: blockerReady ? c.badgeSage : c.badgeGold }]}
              >
                <View style={[styles.statusDot, { backgroundColor: blockerReady ? c.sage : c.primary }]} />
                <View style={{ flex: 1, gap: 2 }}>
                  <T style={{ fontFamily: F.medium }}>{blockerReady ? t('blockerReady') : t('blockerNeedsSetup')}</T>
                  <T variant="small">{blockerReady ? t('blockerReadySub') : t('blockerNeedsSetupSub')}</T>
                </View>
                <T variant="small" color={c.primaryText} style={{ fontFamily: F.bold }}>
                  {blockerReady ? t('blockerReview') : t('blockerFix')}
                </T>
              </Pressable>
              <Divider />
              <T variant="small" color={c.foreground} style={{ fontFamily: F.medium }}>{t('blockedApps')}</T>
              <View style={styles.appGrid}>
                {APPS.map((a) => {
                  const active = settings.blockedApps.includes(a);
                  return (
                    <Pressable
                      key={a}
                      testID={`app-${a}`}
                      accessibilityRole="button"
                      accessibilityState={{ selected: active }}
                      onPress={() => { haptic.tap(); toggleApp(a); }}
                      style={[
                        styles.appTile,
                        {
                          backgroundColor: active ? c.primary : c.card,
                          borderColor: active ? c.primary : c.border,
                        },
                      ]}
                    >
                      {active ? <Feather name="check" size={12} color={c.primaryForeground} /> : null}
                      <T
                        variant="small"
                        numberOfLines={1}
                        color={active ? c.primaryForeground : c.foreground}
                        style={{ fontFamily: active ? F.bold : F.medium, fontSize: 12.5, flexShrink: 1 }}
                      >
                        {a}
                      </T>
                    </Pressable>
                  );
                })}
              </View>
              <T variant="small">{t('blockedNote')}</T>
            </>
          ) : (
            <PlatformNotice testID="you-platform-notice" />
          )}
          <Divider />
          <SwitchRow testID="rest-mode" title={t('restMode')} note={settings.gender === 'sister' ? t('restModeNote') : t('restSisterOnly')}
            value={settings.restMode} disabled={settings.gender !== 'sister'} onChange={setRestMode} />
        </Section>

        {nativeGuard && reminders ? (
          <Section icon="bell" tone="gold" title={t('sectionReminders')} testID="section-reminders">
            <T variant="small">{t('remindersNote')}</T>
            {REMINDER_KEYS.map((k) => (
              <View key={k} style={{ minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                <MaterialCommunityIcons name={PRAYER_ICON[k]} size={22} color={reminders.enabled[k] ? c.primaryText : c.textSoft} />
                <View style={{ flex: 1 }}>
                <SwitchRow testID={`reminder-${k}`} title={t(k)} value={reminders.enabled[k]}
                  onChange={(v) => {
                    setReminders((r) => (r ? { ...r, enabled: { ...r.enabled, [k]: v } } : r));
                    WaqtGuard.setReminderEnabled(k, v).catch(() => refreshPerms());
                  }} />
                </View>
              </View>
            ))}
            {!reminders.exactAlarm ? (
              <>
                <T variant="small">{t('remindersInexact')}</T>
                <Btn label={t('remindersAllowExact')} kind="ghost" testID="reminders-exact"
                  onPress={() => { WaqtGuard.openExactAlarmSettings().catch(() => {}); }} style={{ minHeight: 46 }} />
              </>
            ) : null}
          </Section>
        ) : null}
          </>
        ) : null}

        {youTab === 'setup' ? (
          <>
            <Section icon="map-pin" tone="gold" title={t('sectionSetup')} testID="section-setup">
          <T variant="small" color={c.foreground} style={{ fontFamily: F.medium }}>{t('nameOptional')}</T>
          <TextInput
            testID="you-name-input"
            value={settings.name}
            onChangeText={(name) => updateSettings({ name })}
            placeholder={t('namePlaceholder')}
            placeholderTextColor={c.textSoft}
            maxLength={40}
            style={[styles.input, { color: c.foreground, borderColor: c.faint, backgroundColor: c.secondary, fontFamily: isRTL ? F.arabic : F.body, textAlign: isRTL ? 'right' : 'left' }]}
          />
          <Divider />
          <T variant="small" color={c.foreground} style={{ fontFamily: F.medium }}>{t('identity')}</T>
          <Segmented testID="identity" value={settings.gender} onChange={setGender}
            options={[{ key: 'brother', label: t('brother') }, { key: 'sister', label: t('sister') }, { key: 'skip', label: t('skip') }]} />
          <T variant="small">{t('identityNote')}</T>
          <Divider />
          <T variant="small" color={c.foreground} style={{ fontFamily: F.medium }}>{t('location')}</T>
          <T>{settings.location.source === 'reference' ? t('referenceLocation') : settings.location.source === 'gps' ? `${settings.location.label} · ${t('gpsTag')}` : settings.location.label}</T>
          <View style={styles.wrap}>
            <Chip label={loc.status === 'syncing' ? t('syncing') : t('syncGps')} active onPress={loc.sync} testID="you-gps-sync" />
            {settings.location.source !== 'reference' ? <Chip label={t('useReference')} active={false} onPress={loc.useReference} testID="you-use-reference" /> : null}
          </View>
          <LocationNotice status={loc.status} canAskAgain={loc.canAskAgain} onRetry={loc.sync} onSettings={loc.openSettings} onReference={loc.useReference} onDismiss={loc.dismiss} />
          <Divider />
          <Pressable testID="you-method" onPress={() => { haptic.tap(); setMethodOpen(true); }} style={[styles.linkRow, { minHeight: 44 }]} accessibilityRole="button">
            <View style={{ flex: 1 }}>
              <T variant="small">{t('method')}</T>
              <T style={{ writingDirection: 'ltr', textAlign: isRTL ? 'right' : 'left' }}>{methodName}</T>
            </View>
            <Feather name={chev} size={18} color={c.textSoft} />
          </Pressable>
          <Divider />
          <Pressable
            testID="you-open-onboarding"
            onPress={() => {
              haptic.tap();
              router.push('/onboarding');
            }}
            style={[styles.linkRow, { minHeight: 44 }]}
            accessibilityRole="button"
          >
            <IconBadge tone="gold" icon="book-open" />
            <View style={{ flex: 1 }}>
              <T>{t('openSetupGuide')}</T>
              <T variant="small">{t('openSetupGuideSub')}</T>
            </View>
            <Feather name={chev} size={18} color={c.textSoft} />
          </Pressable>
        </Section>

        <Section icon="sliders" tone="moon" title={t('sectionLook')} testID="section-app">
          <T variant="small" color={c.foreground} style={{ fontFamily: F.medium }}>{t('language')}</T>
          <View style={styles.wrap}>
            {(Object.keys(LANG_NAMES) as Lang[]).map((l) => (
              <Chip key={l} label={LANG_NAMES[l]} active={settings.lang === l} onPress={() => updateSettings({ lang: l })} testID={`lang-${l}`} />
            ))}
          </View>
          <T variant="small" color={c.foreground} style={{ fontFamily: F.medium }}>{t('theme')}</T>
          <Segmented testID="theme" value={settings.theme} onChange={(v) => updateSettings({ theme: v })}
            options={[{ key: 'dark', label: t('themeDark') }, { key: 'light', label: t('themeLight') }]} />
        </Section>
          </>
        ) : null}

        {youTab === 'more' ? (
          <>
            <Section icon="edit-3" tone="amber" title={t('journal')} testID="section-muhasabah">
          <View style={styles.noteInputRow}>
            <TextInput
              testID="journal-input"
              value={draft}
              onChangeText={setDraft}
              placeholder={t('muhasabahPlaceholder')}
              placeholderTextColor={c.textSoft}
              returnKeyType="done"
              onSubmitEditing={() => { if (draft.trim()) { addNote(draft.trim(), null); setDraft(''); } }}
              style={[styles.input, { color: c.foreground, borderColor: c.faint, backgroundColor: c.secondary, fontFamily: isRTL ? F.arabic : F.body, textAlign: isRTL ? 'right' : 'left' }]}
            />
            <Btn label={t('add')} disabled={!draft.trim()} onPress={() => { addNote(draft.trim(), null); setDraft(''); }} testID="journal-add" style={{ minHeight: 46 }} />
          </View>
          {notes.length === 0 ? <T variant="small">{t('journalEmpty')}</T> : notes.map((n) => (
            <View key={n.id} style={[styles.note, { borderColor: c.border }]} testID={`note-${n.id}`}>
              <View style={{ flex: 1, gap: 2 }}>
                <T>{n.text}</T>
                <T variant="small">{new Date(n.at).toLocaleDateString(settings.lang === 'ar' ? 'ar' : settings.lang)}{n.prayer ? ` · ${t(n.prayer)}` : ''}</T>
              </View>
              <Pressable testID={`note-delete-${n.id}`} hitSlop={12} accessibilityLabel={t('delete')} onPress={() => { haptic.tap(); deleteNote(n.id); }} style={{ minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' }}>
                <Feather name="trash-2" size={16} color={c.textSoft} />
              </Pressable>
            </View>
          ))}
        </Section>

        <Section icon="send" tone="gold" title={t('invite')} testID="section-invite">
          <Pressable testID="invite" onPress={invite} style={[styles.linkRow, { minHeight: 44 }]} accessibilityRole="button">
            <View style={{ flex: 1 }}>
              <T variant="small">{t('inviteNote')}</T>
            </View>
            <Feather name="share" size={18} color={c.primaryText} />
          </Pressable>
        </Section>

        <Section icon="lock" tone="moon" title={t('privacy')} testID="section-privacy">
          <T variant="small">{t('privacyNote')}</T>
          {nativeGuard ? (
            <View style={{ gap: 8 }}>
              <Btn kind="outline" label={t('saveToDevice')} onPress={doSaveToDevice} testID="export-save-device" icon={<Feather name="save" size={16} color={c.foreground} />} />
              <Btn kind="ghost" label={t('shareExport')} onPress={doExport} testID="export-data" icon={<Feather name="share-2" size={15} color={c.textSoft} />} />
            </View>
          ) : (
            <Btn kind="outline" label={t('exportData')} onPress={doExport} testID="export-data" icon={<Feather name="download" size={16} color={c.foreground} />} />
          )}
          <T variant="small">{t('exportNote')}</T>
          {exportState === 'saved' ? <T variant="small" color={c.sage}>{t('exportSaved')}</T> : null}
          {exportState === 'done' ? <T variant="small" color={c.sage}>{t('exportDone')}</T> : null}
          {exportState === 'error' ? (
            <View style={styles.linkRow} testID="export-error">
              <T variant="small" color={c.destructive} style={{ flex: 1 }}>{t('exportFail')}</T>
              <Pressable onPress={doExport} hitSlop={12} style={{ minHeight: 44, justifyContent: 'center' }}><T variant="small" color={c.primaryText} style={{ fontFamily: F.bold }}>{t('retry')}</T></Pressable>
            </View>
          ) : null}
          <Btn kind="ghost" label={t('clearData')} onPress={() => setClearOpen(true)} testID="clear-data" />
        </Section>
          </>
        ) : null}

        <View style={styles.footer}>
          {devToast ? <T variant="small" color={c.primary}>Developer tools on</T> : null}
          <Pressable
            testID="you-version"
            delayLongPress={1500}
            onLongPress={onVersionLongPress}
            onPress={() => {
              if (devTools.enabled) {
                haptic.tap();
                setDevOpen(true);
              }
            }}
            style={{ paddingVertical: 10, paddingHorizontal: 16 }}
          >
            <T variant="small" style={{ textAlign: 'center', fontSize: 12 }}>
              waqt. {Constants.expoConfig?.version ?? ''}{devTools.enabled ? ' · dev' : ''}
            </T>
          </Pressable>
        </View>
      </ScrollView>

      <MethodSheet visible={methodOpen} onClose={() => setMethodOpen(false)} />
      <DevToolsSheet visible={devOpen} onClose={() => setDevOpen(false)} perms={perms} onRefreshPerms={refreshPerms} />
      <Sheet visible={clearOpen} onClose={() => setClearOpen(false)} testID="clear-sheet">
        <T variant="title">{t('resetQ')}</T>
        <T variant="small">{t('resetBody')}</T>
        <Btn kind="danger" label={t('confirmClear')} onPress={() => { clearAll(); setClearOpen(false); haptic.warn(); }} testID="clear-confirm" />
        <Btn kind="ghost" label={t('cancel')} onPress={() => setClearOpen(false)} testID="clear-cancel" />
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  sectionHead: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 4 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  appGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  appTile: {
    width: '31.2%',
    flexGrow: 1,
    minHeight: 40,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
  },
  linkRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  statusBox: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 14, borderWidth: 1, minHeight: 56 },
  statusDot: { width: 10, height: 10, borderRadius: 5 },
  noteInputRow: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  // position relative: on web a static input paints under the card's absolute tint gradient.
  input: { position: 'relative', flex: 1, minHeight: 46, borderWidth: 1, borderRadius: 14, paddingHorizontal: 12, fontSize: 15 },
  note: { flexDirection: 'row', alignItems: 'center', gap: 10, borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 10 },
  footer: { alignItems: 'center', gap: 4, paddingTop: 4 },
});
