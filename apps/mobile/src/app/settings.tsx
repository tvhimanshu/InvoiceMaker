import { useState } from 'react';
import { Alert, Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Stack } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CURRENCIES, CURRENCY_CODES, uid, type BankAccount, type BusinessProfile, type CurrencyCode, type DateFormat, type Settings } from '@invoicemaker/core';
import { useData } from '../lib/DataContext';
import { Button, Card, Field, Label, Row, Segmented, Select, colors } from '../components/ui';
import { UpdateSheet } from '../components/UpdatePrompt';
import { checkForUpdate, currentVersion, type MobileUpdate } from '../lib/updates';

const MAX_IMAGE_BYTES = 1024 * 1024;

async function pickImage(): Promise<string | null> {
  const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], base64: true, quality: 0.8, allowsEditing: false });
  if (result.canceled || !result.assets[0]?.base64) return null;
  const asset = result.assets[0];
  if (asset.base64!.length * 0.75 > MAX_IMAGE_BYTES) {
    Alert.alert('Image too large', 'Please choose an image under 1 MB.');
    return null;
  }
  const mime = asset.mimeType === 'image/png' ? 'image/png' : 'image/jpeg';
  return `data:${mime};base64,${asset.base64}`;
}

function ImageRow({ label, value, onChange }: { label: string; value: string; onChange(v: string): void }) {
  return (
    <View>
      <Label>{label}</Label>
      <View style={st.imageRow}>
        <View style={st.imageBox}>{value ? <Image source={{ uri: value }} style={st.image} resizeMode="contain" /> : <Text style={st.muted}>None</Text>}</View>
        <Button title={value ? 'Change' : 'Choose'} onPress={async () => { const v = await pickImage(); if (v) onChange(v); }} />
        {value ? <Button title="Remove" variant="danger" onPress={() => onChange('')} /> : null}
      </View>
    </View>
  );
}

export default function SettingsScreen() {
  const { data, update } = useData();
  const insets = useSafeAreaInsets();
  const [s, setS] = useState<Settings>(data!.settings);
  const [pendingUpdate, setPendingUpdate] = useState<MobileUpdate | null>(null);
  const [checking, setChecking] = useState(false);
  const checkNow = async () => {
    setChecking(true);
    try {
      const found = await checkForUpdate({ force: true, throwOnError: true });
      if (found) setPendingUpdate(found);
      else Alert.alert('You’re up to date', `Invoice Maker ${currentVersion()} is the latest version.`);
    } catch (e) {
      Alert.alert('Could not check for updates', String((e as Error).message || e));
    } finally {
      setChecking(false);
    }
  };
  const dirty = JSON.stringify(s) !== JSON.stringify(data!.settings);
  const p = s.profile;

  const setProfile = (key: keyof BusinessProfile, value: string) => setS((v) => ({ ...v, profile: { ...v.profile, [key]: value } }));
  const setBank = (id: string, patch: Partial<BankAccount>) => setS((v) => ({ ...v, banks: v.banks.map((b) => (b.id === id ? { ...b, ...patch } : b)) }));
  const save = async () => {
    await update({ ...data!, settings: s });
    Alert.alert('Settings saved');
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={90}>
      <Stack.Screen options={{ headerRight: () => <Pressable hitSlop={10} disabled={!dirty} onPress={save}><Text style={[st.headerBtn, !dirty && { opacity: 0.4 }]}>Save</Text></Pressable> }} />
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 + insets.bottom }} keyboardShouldPersistTaps="handled">
        <Text style={[st.muted, { marginBottom: 12 }]}>These details are printed on every invoice.</Text>

        <Card title="Your company">
          <Field label="Company name" value={p.name} onChangeText={(t) => setProfile('name', t)} />
          <Field label="CIN" value={p.cin} autoCapitalize="characters" onChangeText={(t) => setProfile('cin', t)} />
          <Row>
            <Field label="GSTIN" value={p.gstin} autoCapitalize="characters" onChangeText={(t) => setProfile('gstin', t)} />
            <Field label="LUT No." value={p.lutNo} autoCapitalize="characters" onChangeText={(t) => setProfile('lutNo', t)} />
          </Row>
          <Field label="Website" value={p.website} autoCapitalize="none" onChangeText={(t) => setProfile('website', t)} />
          <Field label="Finance email" value={p.financeEmail} autoCapitalize="none" keyboardType="email-address" onChangeText={(t) => setProfile('financeEmail', t)} />
          <Field label="Jurisdiction" value={p.jurisdiction} onChangeText={(t) => setProfile('jurisdiction', t)} />
          <Field label="Address (footer)" value={p.address} multiline onChangeText={(t) => setProfile('address', t)} />
          <Field label="Note under projects" value={p.itemsNote} multiline onChangeText={(t) => setProfile('itemsNote', t)} />
          <Field label="Accent colour (hex)" value={p.accentColor} autoCapitalize="none" onChangeText={(t) => setProfile('accentColor', t)} />
          <ImageRow label="Logo" value={p.logoDataUrl} onChange={(v) => setProfile('logoDataUrl', v)} />
          <ImageRow label="Signature" value={p.signatureDataUrl} onChange={(v) => setProfile('signatureDataUrl', v)} />
        </Card>

        <Card title="Bank accounts" right={
          <Pressable hitSlop={8} onPress={() => setS((v) => ({ ...v, banks: [...v.banks, { id: uid(), label: 'New bank', accountName: '', accountNo: '', bankName: '', branch: '', ifsc: '', swift: '', routingNo: '' }] }))}>
            <Text style={st.link}>+ Add bank</Text>
          </Pressable>
        }>
          {s.banks.map((b) => (
            <View key={b.id} style={st.sub}>
              <Row>
                <Field label="Name in dropdown" value={b.label} onChangeText={(t) => setBank(b.id, { label: t })} />
                <Field label="Bank name on PDF" value={b.bankName} onChangeText={(t) => setBank(b.id, { bankName: t })} />
              </Row>
              <Field label="Branch" value={b.branch} onChangeText={(t) => setBank(b.id, { branch: t })} />
              <Field label="Account name" value={b.accountName} placeholder="Optional" onChangeText={(t) => setBank(b.id, { accountName: t })} />
              <Row>
                <Field label="Account No." value={b.accountNo} keyboardType="number-pad" onChangeText={(t) => setBank(b.id, { accountNo: t })} />
                <Field label="IFSC" value={b.ifsc} autoCapitalize="characters" onChangeText={(t) => setBank(b.id, { ifsc: t.toUpperCase() })} />
              </Row>
              <Row>
                <Field label="SWIFT" value={b.swift} autoCapitalize="characters" onChangeText={(t) => setBank(b.id, { swift: t.toUpperCase() })} />
                <Field label="Routing No." value={b.routingNo} placeholder="USD only" onChangeText={(t) => setBank(b.id, { routingNo: t })} />
              </Row>
              {s.banks.length > 1 && (
                <Pressable onPress={() => Alert.alert(`Remove ${b.label}?`, undefined, [
                  { text: 'Cancel', style: 'cancel' },
                  { text: 'Remove', style: 'destructive', onPress: () => setS((v) => ({ ...v, banks: v.banks.filter((x) => x.id !== b.id) })) },
                ])}><Text style={{ color: colors.danger }}>Remove bank</Text></Pressable>
              )}
            </View>
          ))}
        </Card>

        <Card title="HSN/SAC codes" right={<Pressable hitSlop={8} onPress={() => setS((v) => ({ ...v, hsnCodes: [...v.hsnCodes, { code: '', description: '' }] }))}><Text style={st.link}>+ Add</Text></Pressable>}>
          {s.hsnCodes.map((h, i) => (
            <View key={i} style={st.listRow}>
              <Row>
                <Field label="Code" value={h.code} keyboardType="number-pad" onChangeText={(t) => setS((v) => ({ ...v, hsnCodes: v.hsnCodes.map((x, j) => (j === i ? { ...x, code: t } : x)) }))} />
                <Field label="Description" value={h.description} onChangeText={(t) => setS((v) => ({ ...v, hsnCodes: v.hsnCodes.map((x, j) => (j === i ? { ...x, description: t } : x)) }))} />
              </Row>
              <Pressable hitSlop={8} onPress={() => setS((v) => ({ ...v, hsnCodes: v.hsnCodes.filter((_, j) => j !== i) }))}><Text style={{ color: colors.danger }}>Remove</Text></Pressable>
            </View>
          ))}
        </Card>

        <Card title="Terms options" right={<Pressable hitSlop={8} onPress={() => setS((v) => ({ ...v, termsOptions: [...v.termsOptions, ''] }))}><Text style={st.link}>+ Add</Text></Pressable>}>
          {s.termsOptions.map((t, i) => (
            <View key={i} style={st.listRow}>
              <Field label={`Option ${i + 1}`} value={t} multiline onChangeText={(val) => setS((v) => ({ ...v, termsOptions: v.termsOptions.map((x, j) => (j === i ? val : x)) }))} />
              <Pressable hitSlop={8} onPress={() => setS((v) => ({ ...v, termsOptions: v.termsOptions.filter((_, j) => j !== i) }))}><Text style={{ color: colors.danger }}>Remove</Text></Pressable>
            </View>
          ))}
        </Card>

        <Card title="Defaults for new invoices">
          <Field label="First invoice number" hint="Later ones continue from the last" value={s.invoiceNoStart} onChangeText={(t) => setS((v) => ({ ...v, invoiceNoStart: t }))} />
          <Select<CurrencyCode> label="Currency" value={s.defaultCurrency} onChange={(c) => setS((v) => ({ ...v, defaultCurrency: c }))}
            options={CURRENCY_CODES.map((c) => ({ value: c, label: `${c} — ${CURRENCIES[c].label}` }))} />
          <Segmented<DateFormat> label="Date format" value={s.defaultDateFormat} onChange={(f) => setS((v) => ({ ...v, defaultDateFormat: f }))}
            options={[{ value: 'dd/mm/yyyy', label: 'DD/MM/YYYY' }, { value: 'mm/dd/yyyy', label: 'MM/DD/YYYY' }]} />
        </Card>

        <Button title="Save settings" variant="primary" disabled={!dirty} onPress={save} />

        <Card title="App updates" right={<Text style={st.version}>Version {currentVersion()}</Text>} style={{ marginTop: 14 }}>
          <Text style={st.updatesText}>The app checks for a new version when it opens and is online. Updates keep your invoices and settings.</Text>
          <Button title={checking ? 'Checking…' : 'Check for updates'} disabled={checking} onPress={checkNow} />
        </Card>
        <UpdateSheet update={pendingUpdate} onClose={() => setPendingUpdate(null)} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const st = StyleSheet.create({
  version: { color: colors.muted, fontSize: 13 },
  updatesText: { color: colors.muted, fontSize: 13.5, lineHeight: 19 },
  headerBtn: { color: '#fff', fontSize: 16, fontWeight: '600' },
  link: { color: colors.accentStrong, fontWeight: '600' },
  muted: { color: colors.muted, fontSize: 13 },
  sub: { borderWidth: 1, borderColor: colors.border, borderRadius: 10, padding: 12, gap: 10, backgroundColor: '#fbfcfd' },
  listRow: { gap: 6, paddingBottom: 8, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  imageRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  imageBox: { width: 120, height: 56, borderWidth: 1, borderStyle: 'dashed', borderColor: colors.border, borderRadius: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: '#fff' },
  image: { width: 116, height: 52 },
});
