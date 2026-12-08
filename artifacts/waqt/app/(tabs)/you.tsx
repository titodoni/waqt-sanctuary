import React, { useCallback, useEffect, useState } from 'react';
import { AppState, Platform, Pressable, ScrollView, Share, StyleSheet, TextInput, View } from 'react-native';
import { Feather, MaterialCommunityIcons } from '@expo/vector-icons';
import * as Linking from 'expo-linking';
import { router } from 'expo-router';
import { Gender, useApp } from '@/context/AppContext';
import { useColors } from '@/hooks/useColors';
import { useLocationSync } from '@/hooks/useLocationSync';
import { hasNativeAndroidGuard, syncNativeGuard, WaqtGuard, type WaqtGuardPermissions } from '@/lib/nativeGuard';
import { Lang, LANG_NAMES } from '@/lib/i18n';
import { METHODS } from '@/lib/prayer';
import { haptic } from '@/lib/haptics';
import { APK_URL } from '@/lib/links';
import { Btn, Card, Chip, F, Segmented, Sheet, SwitchRow, T, useWebInsets } from '@/components/ui';
import { LocationNotice, MethodSheet } from '@/components/prayer';

const APPS = ['Instagram', 'TikTok', 'YouTube', 'X', 'Reddit', 'Snapchat', 'Threads', 'Discord', 'Netflix'];

function Section({ icon, title, children, testID }: { icon: keyof typeof MaterialCommunityIcons.glyphMap; title: string; children: React.ReactNode; testID?: string }) {
  const c = useColors();
  return (
    <View style={{ gap: 10 }} testID={testID}>
      <View style={styles.sectionHead}>
        <MaterialCommunityIcons name={icon} size={16} color={c.primary} />
        <T variant="title" style={{ fontSize: 18 }}>{title}</T>
      </View>
      <Card style={{ gap: 14 }}>{children}</Card>
    </View>
  );
}

function Divider() {
  const c = useColors();
  return <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: c.border }} />;
}

export default function YouScreen() {
  const c = useColors();
  const { t, settings, updateSettings, setRestMode, notes, addNote, deleteNote, clearAll, exportJSON, isRTL } = useApp();
  const { top, bottom } = useWebInsets();
  const loc = useLocationSync();
  const [methodOpen, setMethodOpen] = useState(false);
  const [clearOpen, setClearOpen] = useState(false);
  const [draft, setDraft] = useState('');
  const [exportState, setExportState] = useState<'idle' | 'done' | 'error'>('idle');
  const nativeGuard = hasNativeAndroidGuard();
  const [perms, setPerms] = useState<WaqtGuardPermissions>({
    overlay: false,
    accessibility: false,
    batteryIgnored: false,
    demoForceWindow: false,
  });

  const refreshPerms = useCallback(() => {
    if (!nativeGuard) return;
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
    const url = Linking.createURL('/');
    try { await Share.share({ message: t('inviteMessage', { url }) }); } catch {}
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

  const methodName = METHODS.find((m) => m.id === settings.method)?.name ?? `#${settings.method}`;
  const chev = isRTL ? 'chevron-left' : 'chevron-right';

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <ScrollView contentContainerStyle={{ paddingTop: top + 14, paddingBottom: bottom + 110, paddingHorizontal: 18, gap: 22 }} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        <T variant="display" style={{ fontSize: 30 }}>{t('youTitle')}</T>

        <Section icon="shield-half-full" title={t('sectionShield')} testID="section-shield">
          <T variant="small" color={c.foreground} style={{ fontFamily: F.medium }}>{t('blockedApps')}</T>
          <View style={styles.wrap}>
            {APPS.map((a) => <Chip key={a} label={a} active={settings.blockedApps.includes(a)} onPress={() => toggleApp(a)} testID={`app-${a}`} />)}
          </View>
          <T variant="small">{t('blockedNote')}</T>
          {nativeGuard ? (
            <View style={{ gap: 10, padding: 12, borderRadius: 16, borderWidth: StyleSheet.hairlineWidth, borderColor: c.primary, backgroundColor: c.background }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                <T variant="label" color={c.primary}>Android App Blocker</T>
                <T variant="small" color={perms.overlay && perms.accessibility ? c.sage : c.mutedForeground}>
                  {perms.overlay && perms.accessibility ? 'Ready' : 'Setup needed'}
                </T>
              </View>
              <T variant="small">
                On-device only: waqt. checks only which blocked app opens during prayer time (never reads DMs or screen text). On Android 14+, open App Info → ⋮ → Allow restricted settings first.
              </T>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                <Chip label="1. App Info (⋮)" active={false} onPress={() => { void WaqtGuard.openAppInfo(); }} />
                <Chip label={`2. Overlay${perms.overlay ? ' ✓' : ''}`} active={perms.overlay} onPress={() => { void WaqtGuard.openOverlaySettings(); }} />
                <Chip label={`3. Waqt Guard${perms.accessibility ? ' ✓' : ''}`} active={perms.accessibility} onPress={() => { void WaqtGuard.openAccessibilitySettings(); }} />
                <Chip label={`4. Battery${perms.batteryIgnored ? ' ✓' : ''}`} active={perms.batteryIgnored} onPress={() => { void WaqtGuard.openBatterySettings(); }} />
              </View>
              <Btn
                testID="test-real-ig"
                label="Test on Real IG (Adhan in 10s)"
                onPress={() => {
                  WaqtGuard.scheduleTestAdhan(10, 'Dhuhr · Adhan')
                    .then(() => {
                      haptic.success();
                      setPerms((p) => ({ ...p, demoForceWindow: true }));
                    })
                    .catch(() => {
                      void WaqtGuard.openOverlaySettings();
                    });
                }}
              />
              <T variant="small">
                Tap above, then immediately open real Instagram or TikTok and scroll. In 10s, waqt. will lock your screen over the live feed.
              </T>
              <SwitchRow
                testID="force-window-switch"
                title="Force Prayer Window Now"
                note="Keep blocked apps paused until turned off"
                value={perms.demoForceWindow}
                onChange={(next) => {
                  WaqtGuard.setDemoForceWindow(next)
                    .then((res) => setPerms((p) => ({ ...p, demoForceWindow: res.enabled })))
                    .catch(() => {});
                }}
              />
            </View>
          ) : (
            <View style={{ gap: 10 }}>
              {Platform.OS === 'web' ? (
                <View testID="you-web-sim-notice" style={{ gap: 4, padding: 12, borderRadius: 14, borderWidth: StyleSheet.hairlineWidth, borderColor: c.border, backgroundColor: c.background }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Feather name="globe" size={14} color={c.primary} />
                    <T variant="small" color={c.foreground} style={{ fontFamily: F.medium }}>{t('webSimTitle')}</T>
                  </View>
                  <T variant="small" style={{ fontSize: 11.5 }}>{t('webSimBody')}</T>
                </View>
              ) : null}
              <Btn
                testID="you-download-apk"
                kind="outline"
                label={t('downloadApk')}
                icon={<Feather name="download" size={15} color={c.foreground} />}
                onPress={() => {
                  haptic.tap();
                  if (Platform.OS === 'web' && typeof window !== 'undefined') {
                    window.open(APK_URL, '_blank', 'noopener,noreferrer');
                  } else {
                    void Linking.openURL(APK_URL);
                  }
                }}
              />
            </View>
          )}
          <Divider />
          <SwitchRow testID="rest-mode" title={t('restMode')} note={settings.gender === 'sister' ? t('restModeNote') : t('restSisterOnly')}
            value={settings.restMode} disabled={settings.gender !== 'sister'} onChange={setRestMode} />
          <Divider />
          <T variant="small" color={c.foreground} style={{ fontFamily: F.medium }}>{t('journal')}</T>
          <View style={styles.noteInputRow}>
            <TextInput
              testID="journal-input"
              value={draft}
              onChangeText={setDraft}
              placeholder={t('muhasabahPlaceholder')}
              placeholderTextColor={c.faint}
              returnKeyType="done"
              onSubmitEditing={() => { if (draft.trim()) { addNote(draft.trim(), null); setDraft(''); } }}
              style={[styles.input, { color: c.foreground, borderColor: c.border, backgroundColor: c.background, fontFamily: isRTL ? F.arabic : F.body, textAlign: isRTL ? 'right' : 'left' }]}
            />
            <Btn label={t('add')} disabled={!draft.trim()} onPress={() => { addNote(draft.trim(), null); setDraft(''); }} testID="journal-add" style={{ minHeight: 46 }} />
          </View>
          {notes.length === 0 ? <T variant="small">{t('journalEmpty')}</T> : notes.map((n) => (
            <View key={n.id} style={[styles.note, { borderColor: c.border }]} testID={`note-${n.id}`}>
              <View style={{ flex: 1, gap: 2 }}>
                <T>{n.text}</T>
                <T variant="small">{new Date(n.at).toLocaleDateString(settings.lang === 'ar' ? 'ar' : settings.lang)}{n.prayer ? ` · ${t(n.prayer)}` : ''}</T>
              </View>
              <Pressable testID={`note-delete-${n.id}`} hitSlop={10} accessibilityLabel={t('delete')} onPress={() => { haptic.tap(); deleteNote(n.id); }}>
                <Feather name="trash-2" size={16} color={c.mutedForeground} />
              </Pressable>
            </View>
          ))}
        </Section>

        <Section icon="compass-outline" title={t('sectionSetup')} testID="section-setup">
          <T variant="small" color={c.foreground} style={{ fontFamily: F.medium }}>{t('identity')}</T>
          <Segmented testID="identity" value={settings.gender} onChange={setGender}
            options={[{ key: 'brother', label: t('brother') }, { key: 'sister', label: t('sister') }, { key: 'skip', label: t('skip') }]} />
          <T variant="small">{t('identityNote')}</T>
          <SwitchRow testID="friday-preview" title={t('fridayPreview')} note={t('fridayPreviewNote')} value={settings.fridayPreview} onChange={(v) => updateSettings({ fridayPreview: v })} />
          <Divider />
          <T variant="small" color={c.foreground} style={{ fontFamily: F.medium }}>{t('location')}</T>
          <T>{settings.location.source === 'reference' ? t('referenceLocation') : `${settings.location.label} · ${t('gpsTag')}`}</T>
          <View style={styles.wrap}>
            <Chip label={loc.status === 'syncing' ? t('syncing') : t('syncGps')} active onPress={loc.sync} testID="you-gps-sync" />
            {settings.location.source === 'gps' ? <Chip label={t('useReference')} active={false} onPress={loc.useReference} testID="you-use-reference" /> : null}
          </View>
          <LocationNotice status={loc.status} canAskAgain={loc.canAskAgain} onRetry={loc.sync} onSettings={loc.openSettings} onReference={loc.useReference} onDismiss={loc.dismiss} />
          <Divider />
          <Pressable testID="you-method" onPress={() => { haptic.tap(); setMethodOpen(true); }} style={styles.linkRow} accessibilityRole="button">
            <View style={{ flex: 1 }}>
              <T variant="small">{t('method')}</T>
              <T style={{ writingDirection: 'ltr', textAlign: isRTL ? 'right' : 'left' }}>{methodName}</T>
            </View>
            <Feather name={chev} size={18} color={c.mutedForeground} />
          </Pressable>
        </Section>

        <Section icon="tune-variant" title={t('sectionApp')} testID="section-app">
          <T variant="small" color={c.foreground} style={{ fontFamily: F.medium }}>{t('language')}</T>
          <View style={styles.wrap}>
            {(Object.keys(LANG_NAMES) as Lang[]).map((l) => (
              <Chip key={l} label={LANG_NAMES[l]} active={settings.lang === l} onPress={() => updateSettings({ lang: l })} testID={`lang-${l}`} />
            ))}
          </View>
          <T variant="small" color={c.foreground} style={{ fontFamily: F.medium }}>{t('theme')}</T>
          <Segmented testID="theme" value={settings.theme} onChange={(v) => updateSettings({ theme: v })}
            options={[{ key: 'dark', label: t('themeDark') }, { key: 'light', label: t('themeLight') }]} />
          <Divider />
          <Pressable testID="you-demo" onPress={() => { haptic.tap(); router.push('/scroll'); }} style={styles.linkRow} accessibilityRole="button">
            <MaterialCommunityIcons name="gesture-swipe-vertical" size={16} color={c.mutedForeground} />
            <T style={{ flex: 1 }}>{t('openDemo')}</T>
            <T variant="small">{t('demoPill')}</T>
            <Feather name={chev} size={18} color={c.mutedForeground} />
          </Pressable>
          <Pressable testID="invite" onPress={invite} style={styles.linkRow} accessibilityRole="button">
            <Feather name="share" size={15} color={c.mutedForeground} />
            <View style={{ flex: 1 }}>
              <T>{t('invite')}</T>
              <T variant="small">{t('inviteNote')}</T>
            </View>
          </Pressable>
          <Divider />
          <View style={styles.linkRow}>
            <Feather name="lock" size={14} color={c.sage} />
            <T style={{ fontFamily: F.medium }}>{t('privacy')}</T>
          </View>
          <T variant="small">{t('privacyNote')}</T>
          <Btn kind="outline" label={t('exportData')} onPress={doExport} testID="export-data" icon={<Feather name="download" size={16} color={c.foreground} />} />
          <T variant="small">{t('exportNote')}</T>
          {exportState === 'done' ? <T variant="small" color={c.sage}>{t('exportDone')}</T> : null}
          {exportState === 'error' ? (
            <View style={styles.linkRow} testID="export-error">
              <T variant="small" color={c.destructive} style={{ flex: 1 }}>{t('exportFail')}</T>
              <Pressable onPress={doExport} hitSlop={8}><T variant="small" color={c.primary} style={{ fontFamily: F.bold }}>{t('retry')}</T></Pressable>
            </View>
          ) : null}
          <Btn kind="ghost" label={t('clearData')} onPress={() => setClearOpen(true)} testID="clear-data" />
        </Section>
      </ScrollView>

      <MethodSheet visible={methodOpen} onClose={() => setMethodOpen(false)} />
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
  linkRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  noteInputRow: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  input: { flex: 1, minHeight: 46, borderWidth: 1, borderRadius: 14, paddingHorizontal: 12, fontSize: 15 },
  note: { flexDirection: 'row', alignItems: 'center', gap: 10, borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 10 },
});
