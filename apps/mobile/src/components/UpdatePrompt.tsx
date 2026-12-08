import { useEffect, useState } from 'react';
import { Alert, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { checkForUpdate, currentVersion, downloadAndInstall, type MobileUpdate } from '../lib/updates';
import { Button, colors } from './ui';

/** Sheet with release notes and the download/install button. */
export function UpdateSheet({ update, onClose }: { update: MobileUpdate | null; onClose(): void }) {
  const insets = useSafeAreaInsets();
  const [progress, setProgress] = useState<number | null>(null);

  const start = async () => {
    if (!update) return;
    setProgress(0);
    try {
      await downloadAndInstall(update, setProgress);
    } catch (e) {
      Alert.alert('Download failed', `${String((e as Error).message || e)}\n\nCheck your internet connection and try again.`);
    } finally {
      setProgress(null);
    }
  };

  return (
    <Modal visible={!!update} transparent animationType="slide" onRequestClose={() => { if (progress === null) onClose(); }}>
      <Pressable style={s.backdrop} onPress={() => { if (progress === null) onClose(); }} />
      <View style={[s.sheet, { paddingBottom: insets.bottom + 16 }]}>
        <Text style={s.title}>Version {update?.version} is available</Text>
        <Text style={s.muted}>You have {currentVersion()}. Your invoices and settings are kept.</Text>
        {update?.notes ? (
          <ScrollView style={s.notes}><Text style={s.notesText}>{update.notes}</Text></ScrollView>
        ) : null}
        {progress !== null ? (
          <View style={{ gap: 6 }}>
            <View style={s.bar}><View style={[s.barFill, { width: `${Math.round(progress * 100)}%` }]} /></View>
            <Text style={s.muted}>{progress < 1 ? `Downloading… ${Math.round(progress * 100)}%` : 'Opening installer…'}</Text>
          </View>
        ) : (
          <View style={{ gap: 10 }}>
            <Button title="Download and install" variant="primary" onPress={start} />
            <Button title="Later" variant="ghost" onPress={onClose} />
          </View>
        )}
        <Text style={s.hint}>If Android asks, allow Invoice Maker to install apps, then tap Update.</Text>
      </View>
    </Modal>
  );
}

/** Checks quietly when the list screen opens and shows a banner when a newer version exists. */
export function UpdateBanner() {
  const [update, setUpdate] = useState<MobileUpdate | null>(null);
  const [open, setOpen] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    let alive = true;
    const t = setTimeout(() => checkForUpdate().then((u) => alive && setUpdate(u)), 3000);
    return () => { alive = false; clearTimeout(t); };
  }, []);

  if (!update || dismissed) return null;
  return (
    <>
      <Pressable style={({ pressed }) => [s.banner, pressed && { opacity: 0.85 }]} onPress={() => setOpen(true)}>
        <View style={{ flex: 1 }}>
          <Text style={s.bannerTitle}>Update available: {update.version}</Text>
          <Text style={s.bannerText}>Tap to see what’s new and install.</Text>
        </View>
        <Pressable hitSlop={12} onPress={() => setDismissed(true)}><Text style={s.bannerClose}>✕</Text></Pressable>
      </Pressable>
      <UpdateSheet update={open ? update : null} onClose={() => setOpen(false)} />
    </>
  );
}

const s = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.35)' },
  sheet: { backgroundColor: '#fff', borderTopLeftRadius: 16, borderTopRightRadius: 16, padding: 20, gap: 12, maxHeight: '80%' },
  title: { fontSize: 18, fontWeight: '700', color: colors.text },
  muted: { color: colors.muted, fontSize: 13.5 },
  hint: { color: colors.muted, fontSize: 12, textAlign: 'center' },
  notes: { maxHeight: 220, backgroundColor: '#f8fafb', borderRadius: 10, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border, padding: 12 },
  notesText: { color: colors.text, fontSize: 14, lineHeight: 20 },
  bar: { height: 8, borderRadius: 4, backgroundColor: colors.accentSoft, overflow: 'hidden' },
  barFill: { height: '100%', backgroundColor: colors.accent },
  banner: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: colors.accentSoft, borderColor: colors.accent, borderWidth: 1, borderRadius: 12, padding: 12, marginBottom: 12 },
  bannerTitle: { color: colors.accentStrong, fontWeight: '700', fontSize: 15 },
  bannerText: { color: colors.text, fontSize: 13, marginTop: 2 },
  bannerClose: { color: colors.muted, fontSize: 16, paddingHorizontal: 4 },
});
