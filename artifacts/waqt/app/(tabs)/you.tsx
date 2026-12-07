import React, { useState } from 'react';
import { Pressable, ScrollView, Share, StyleSheet, TextInput, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import * as Linking from 'expo-linking';
import { Gender, useApp } from '@/context/AppContext';
import { useColors } from '@/hooks/useColors';
import { useLocationSync } from '@/hooks/useLocationSync';
import { Lang, LANG_NAMES } from '@/lib/i18n';
import { METHODS } from '@/lib/prayer';
import { haptic } from '@/lib/haptics';
import { Btn, Card, Chip, F, Segmented, Sheet, SwitchRow, T, useWebInsets } from '@/components/ui';
import { LocationNotice, MethodSheet } from '@/components/prayer';

const APPS = ['Instagram', 'TikTok', 'YouTube', 'X', 'Reddit', 'Snapchat', 'Threads', 'Discord', 'Netflix', 'Mobile games'];

export default function YouScreen() {
  const c = useColors();
  const { t, settings, updateSettings, setRestMode, notes, addNote, deleteNote, clearAll, isRTL } = useApp();
  const { top, bottom } = useWebInsets();
  const loc = useLocationSync();
  const [methodOpen, setMethodOpen] = useState(false);
  const [clearOpen, setClearOpen] = useState(false);
  const [draft, setDraft] = useState('');

  const setGender = (g: Gender) => {
    if (g !== 'sister' && settings.restMode) setRestMode(false);
    updateSettings({ gender: g });
  };

  const invite = async () => {
    const url = Linking.createURL('/');
    try { await Share.share({ message: t('inviteMessage', { url }) }); } catch {}
  };

  const toggleApp = (a: string) => {
    const has = settings.blockedApps.includes(a);
    updateSettings({ blockedApps: has ? settings.blockedApps.filter((x) => x !== a) : [...settings.blockedApps, a] });
  };

  const methodName = METHODS.find((m) => m.id === settings.method)?.name ?? `#${settings.method}`;

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <ScrollView contentContainerStyle={{ paddingTop: top + 14, paddingBottom: bottom + 110, paddingHorizontal: 20, gap: 16 }} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        <T variant="display" style={{ fontSize: 30 }}>{t('youTitle')}</T>

        <Card style={{ gap: 12 }}>
          <T variant="label">{t('language')}</T>
          <View style={styles.wrap}>
            {(Object.keys(LANG_NAMES) as Lang[]).map((l) => (
              <Chip key={l} label={LANG_NAMES[l]} active={settings.lang === l} onPress={() => updateSettings({ lang: l })} testID={`lang-${l}`} />
            ))}
          </View>
        </Card>

        <Card style={{ gap: 12 }}>
          <T variant="label">{t('identity')}</T>
          <Segmented testID="identity" value={settings.gender} onChange={setGender}
            options={[{ key: 'brother', label: t('brother') }, { key: 'sister', label: t('sister') }, { key: 'skip', label: t('skip') }]} />
          <T variant="small">{t('identityNote')}</T>
          <View style={[styles.divider, { backgroundColor: c.border }]} />
          <SwitchRow testID="friday-preview" title={t('fridayPreview')} note={t('fridayPreviewNote')} value={settings.fridayPreview} onChange={(v) => updateSettings({ fridayPreview: v })} />
          <SwitchRow testID="rest-mode" title={t('restMode')} note={settings.gender === 'sister' ? t('restModeNote') : t('restSisterOnly')}
            value={settings.restMode} disabled={settings.gender !== 'sister'} onChange={setRestMode} />
        </Card>

        <Card style={{ gap: 12 }}>
          <T variant="label">{t('theme')}</T>
          <Segmented testID="theme" value={settings.theme} onChange={(v) => updateSettings({ theme: v })}
            options={[{ key: 'dark', label: t('themeDark') }, { key: 'light', label: t('themeLight') }]} />
        </Card>

        <Card style={{ gap: 12 }}>
          <T variant="label">{t('location')}</T>
          <T>{settings.location.source === 'reference' ? t('referenceLocation') : `${settings.location.label} · ${t('gpsTag')}`}</T>
          <View style={styles.wrap}>
            <Chip label={loc.status === 'syncing' ? t('syncing') : t('syncGps')} active onPress={loc.sync} testID="you-gps-sync" />
            {settings.location.source === 'gps' ? <Chip label={t('useReference')} active={false} onPress={loc.useReference} testID="you-use-reference" /> : null}
          </View>
          <LocationNotice status={loc.status} canAskAgain={loc.canAskAgain} onRetry={loc.sync} onSettings={loc.openSettings} onReference={loc.useReference} onDismiss={loc.dismiss} />
          <View style={[styles.divider, { backgroundColor: c.border }]} />
          <Pressable testID="you-method" onPress={() => { haptic.tap(); setMethodOpen(true); }} style={styles.linkRow}>
            <View style={{ flex: 1 }}>
              <T variant="small">{t('method')}</T>
              <T>{methodName}</T>
            </View>
            <Feather name={isRTL ? 'chevron-left' : 'chevron-right'} size={18} color={c.mutedForeground} />
          </Pressable>
        </Card>

        <Card style={{ gap: 12 }}>
          <T variant="label">{t('blockedApps')}</T>
          <View style={styles.wrap}>
            {APPS.map((a) => <Chip key={a} label={a} active={settings.blockedApps.includes(a)} onPress={() => toggleApp(a)} testID={`app-${a}`} />)}
          </View>
          <T variant="small" color={c.calm}>{t('blockedNote')}</T>
        </Card>

        <Card style={{ gap: 12 }}>
          <T variant="label">{t('journal')}</T>
          <View style={styles.noteInputRow}>
            <TextInput
              testID="journal-input"
              value={draft}
              onChangeText={setDraft}
              placeholder={t('muhasabahPlaceholder')}
              placeholderTextColor={c.faint}
              style={[styles.input, { color: c.foreground, borderColor: c.border, backgroundColor: c.background, fontFamily: isRTL ? F.arabic : F.body, textAlign: isRTL ? 'right' : 'left' }]}
            />
            <Btn label={t('add')} disabled={!draft.trim()} onPress={() => { addNote(draft.trim(), null); setDraft(''); }} testID="journal-add" style={{ minHeight: 46 }} />
          </View>
          {notes.length === 0 ? <T variant="small">{t('journalEmpty')}</T> : notes.map((n) => (
            <View key={n.id} style={[styles.note, { borderColor: c.border }]} testID={`note-${n.id}`}>
              <View style={{ flex: 1, gap: 2 }}>
                <T>{n.text}</T>
                <T variant="small">{new Date(n.at).toLocaleDateString()}{n.prayer ? ` · ${t(n.prayer)}` : ''}</T>
              </View>
              <Pressable testID={`note-delete-${n.id}`} hitSlop={10} onPress={() => { haptic.tap(); deleteNote(n.id); }}>
                <Feather name="trash-2" size={16} color={c.mutedForeground} />
              </Pressable>
            </View>
          ))}
        </Card>

        <Card style={{ gap: 10 }} tone="soft">
          <T style={{ fontFamily: F.bold }}>{t('invite')}</T>
          <T variant="small">{t('inviteNote')}</T>
          <Btn label={t('invite')} onPress={invite} testID="invite" icon={<Feather name="share" size={16} color={c.primaryForeground} />} />
        </Card>

        <Card style={{ gap: 8 }}>
          <View style={styles.linkRow}>
            <Feather name="lock" size={14} color={c.calm} />
            <T variant="label">{t('privacy')}</T>
          </View>
          <T variant="small">{t('privacyNote')}</T>
          <Btn kind="outline" label={t('clearData')} onPress={() => setClearOpen(true)} testID="clear-data" />
        </Card>
      </ScrollView>

      <MethodSheet visible={methodOpen} onClose={() => setMethodOpen(false)} />
      <Sheet visible={clearOpen} onClose={() => setClearOpen(false)} testID="clear-sheet">
        <T variant="title">{t('clearDataQ')}</T>
        <Btn kind="danger" label={t('confirmClear')} onPress={() => { clearAll(); setClearOpen(false); haptic.warn(); }} testID="clear-confirm" />
        <Btn kind="ghost" label={t('cancel')} onPress={() => setClearOpen(false)} testID="clear-cancel" />
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  divider: { height: StyleSheet.hairlineWidth },
  linkRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  noteInputRow: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  input: { flex: 1, minHeight: 46, borderWidth: 1, borderRadius: 14, paddingHorizontal: 12, fontSize: 15 },
  note: { flexDirection: 'row', alignItems: 'center', gap: 10, borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 10 },
});
