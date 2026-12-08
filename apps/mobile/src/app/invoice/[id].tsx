import { useEffect, useMemo, useState } from 'react';
import { Alert, BackHandler, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  CURRENCIES,
  CURRENCY_CODES,
  clientDiffers,
  computeTotals,
  duplicateInvoice,
  emptyLineItem,
  findClientByCompany,
  formatMoney,
  newInvoice,
  rememberClient,
  sortedClients,
  upsertClient,
  upsertInvoice,
  validateInvoice,
  type ClientDetails,
  type CurrencyCode,
  type DateFormat,
  type Invoice,
  type LineItem,
  type SavedClient,
  type TaxMode,
} from '@invoicemaker/core';
import { useData } from '../../lib/DataContext';
import { printPreview, sharePdf } from '../../lib/pdf';
import { Button, Card, ClientPicker, DateField, Field, Row, Segmented, Select, colors } from '../../components/ui';

const decimal = (t: string) => t.replace(/[^\d.,]/g, '');
const percent = (t: string) => t.replace(/[^\d.]/g, '');

export default function InvoiceEditorScreen() {
  const { id, from, client: clientId } = useLocalSearchParams<{ id: string; from?: string; client?: string }>();
  const { data, update } = useData();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const settings = data!.settings;

  const [initial] = useState<Invoice | null>(() => {
    if (id === 'new') {
      const source = from ? data!.invoices.find((i) => i.id === from) : undefined;
      const fresh = source ? duplicateInvoice(data!, source) : newInvoice(data!);
      const c = clientId ? data!.clients.find((x) => x.id === clientId) : undefined;
      if (c) fresh.client = { company: c.company, address: c.address, contactName: c.contactName, gstin: c.gstin };
      return fresh;
    }
    return data!.invoices.find((i) => i.id === id) ?? null;
  });
  const [inv, setInv] = useState<Invoice>(initial ?? newInvoice(data!));
  const [baseline, setBaseline] = useState(id === 'new' ? '' : JSON.stringify(initial));
  const [busy, setBusy] = useState(false);
  const [picking, setPicking] = useState(false);
  const dirty = JSON.stringify(inv) !== baseline;
  const totals = useMemo(() => computeTotals(inv), [inv]);
  const money = (minor: number) => `${CURRENCIES[inv.currency].symbol} ${formatMoney(minor, inv.currency)}`;

  const leave = () => {
    if (!dirty) return router.back();
    Alert.alert('Discard changes?', 'This invoice has unsaved changes.', [
      { text: 'Keep editing', style: 'cancel' },
      { text: 'Discard', style: 'destructive', onPress: () => router.back() },
    ]);
  };

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!dirty) return false;
      leave();
      return true;
    });
    return () => sub.remove();
  });

  if (!initial) {
    return <View style={{ padding: 24 }}><Text>Invoice not found.</Text></View>;
  }

  const set = <K extends keyof Invoice>(key: K, value: Invoice[K]) => setInv((v) => ({ ...v, [key]: value }));
  const setClient = (key: keyof ClientDetails, value: string) => setInv((v) => ({ ...v, client: { ...v.client, [key]: value } }));
  const setItem = (itemId: string, patch: Partial<LineItem>) => setInv((v) => ({ ...v, items: v.items.map((i) => (i.id === itemId ? { ...i, ...patch } : i)) }));

  const save = async (): Promise<boolean> => {
    const errors = validateInvoice(inv, data!);
    if (errors.length) {
      Alert.alert('Please check the invoice', errors.join('\n'));
      return false;
    }
    await update(rememberClient(upsertInvoice(data!, inv), inv.client));
    setBaseline(JSON.stringify(inv));
    return true;
  };

  const run = async (task: () => Promise<unknown>) => {
    setBusy(true);
    try {
      await task();
    } catch (e) {
      Alert.alert('Something went wrong', String(e));
    } finally {
      setBusy(false);
    }
  };

  const clients = sortedClients(data!);
  const savedClient = findClientByCompany(data!, inv.client.company);
  const pickClient = (c: SavedClient) =>
    setInv((v) => ({ ...v, client: { company: c.company, address: c.address, contactName: c.contactName, gstin: c.gstin } }));
  const termsOptions = settings.termsOptions.includes(inv.terms) || !inv.terms ? settings.termsOptions : [inv.terms, ...settings.termsOptions];
  const hsnOptions = settings.hsnCodes.some((h) => h.code === inv.hsn) || !inv.hsn ? settings.hsnCodes : [{ code: inv.hsn, description: '' }, ...settings.hsnCodes];

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={90}>
      <Stack.Screen
        options={{
          title: baseline ? inv.invoiceNo : 'New invoice',
          gestureEnabled: !dirty,
          headerLeft: () => <Pressable hitSlop={10} onPress={leave} style={{ marginRight: 20 }}><Text style={st.headerBtn}>‹ Back</Text></Pressable>,
          headerRight: () => <Pressable hitSlop={10} disabled={busy} onPress={() => run(async () => (await save()) && Alert.alert('Saved'))}><Text style={st.headerBtn}>Save</Text></Pressable>,
        }}
      />
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 150 + insets.bottom }} keyboardShouldPersistTaps="handled">
        <Card
          title="Bill to"
          right={clients.length > 0 ? (
            <Pressable hitSlop={8} onPress={() => setPicking(true)}><Text style={st.link}>Saved clients ▾</Text></Pressable>
          ) : undefined}
        >
          <ClientPicker visible={picking} clients={clients} onPick={pickClient} onClose={() => setPicking(false)} />
          <Field label="Company" value={inv.client.company} placeholder="Company name" onChangeText={(t) => setClient('company', t)} />
          <Field label="Address" value={inv.client.address} placeholder="Address, country" multiline onChangeText={(t) => setClient('address', t)} />
          <Row>
            <Field label="Client" value={inv.client.contactName} placeholder="Client name" onChangeText={(t) => setClient('contactName', t)} />
            <Field label="GST Number" value={inv.client.gstin} placeholder="GST Number" autoCapitalize="characters" onChangeText={(t) => setClient('gstin', t.toUpperCase())} />
          </Row>
          {inv.client.company.trim() ? (
            !savedClient ? (
              <Text style={st.muted}>New client: saved to Clients when you save this invoice.</Text>
            ) : clientDiffers(savedClient, inv.client) ? (
              <View style={{ gap: 8 }}>
                <Text style={st.warn}>Details differ from the saved client.</Text>
                <Row>
                  <Button title="Update saved" style={{ flex: 1, paddingVertical: 9 }} onPress={() => run(async () => {
                    await update(upsertClient(data!, { ...savedClient, ...inv.client }));
                    Alert.alert('Saved client updated', savedClient.company);
                  })} />
                  <Button title="Use saved" variant="ghost" style={{ flex: 1, paddingVertical: 9 }} onPress={() => pickClient(savedClient)} />
                </Row>
              </View>
            ) : (
              <Text style={st.muted}>✓ Saved client</Text>
            )
          ) : null}
        </Card>

        <Card title="Invoice details">
          <Row>
            <Field label="Invoice No." value={inv.invoiceNo} autoCapitalize="characters" onChangeText={(t) => set('invoiceNo', t)} />
            <Field label="Ref No." value={inv.refNo} placeholder="Ref No." onChangeText={(t) => set('refNo', t)} />
          </Row>
          <Row>
            <DateField label="Date" value={inv.date} format={inv.dateFormat} onChange={(d) => set('date', d)} />
            <Field label="Mode" value={inv.paymentMode} placeholder="Mode" onChangeText={(t) => set('paymentMode', t)} />
          </Row>
          <Segmented<DateFormat> label="Date format on PDF" value={inv.dateFormat} onChange={(v) => set('dateFormat', v)}
            options={[{ value: 'dd/mm/yyyy', label: 'DD/MM/YYYY' }, { value: 'mm/dd/yyyy', label: 'MM/DD/YYYY' }]} />
          <Row>
            <Segmented<'yes' | 'no'> label="LUT No." hint={inv.lut && settings.profile.lutNo.trim() ? settings.profile.lutNo : 'PDF shows NA'} value={inv.lut ? 'yes' : 'no'} onChange={(v) => set('lut', v === 'yes')}
              options={[{ value: 'yes', label: 'Yes' }, { value: 'no', label: 'No' }]} />
            <Select label="Bank" value={inv.bankId} onChange={(v) => set('bankId', v)} options={settings.banks.map((b) => ({ value: b.id, label: b.label }))} />
          </Row>
          <Row>
            <Select<CurrencyCode> label="Currency" value={inv.currency} onChange={(v) => set('currency', v)}
              options={CURRENCY_CODES.map((c) => ({ value: c, label: `${c} — ${CURRENCIES[c].label}` }))} />
            <Select label="HSN/SAC" value={inv.hsn} onChange={(v) => set('hsn', v)}
              options={hsnOptions.map((h) => ({ value: h.code, label: h.code, sub: h.description }))} />
          </Row>
        </Card>

        <Card title="Projects" right={<Pressable hitSlop={8} onPress={() => set('items', [...inv.items, emptyLineItem()])}><Text style={st.link}>+ Add project</Text></Pressable>}>
          {inv.items.map((item, index) => (
            <View key={item.id} style={st.item}>
              <View style={st.itemHead}>
                <Text style={st.itemNo}>Project {index + 1}</Text>
                {inv.items.length > 1 && (
                  <Pressable hitSlop={8} onPress={() => set('items', inv.items.filter((i) => i.id !== item.id))}><Text style={{ color: colors.danger }}>Remove</Text></Pressable>
                )}
              </View>
              <Field label="Details" value={item.description} placeholder="Project details" multiline onChangeText={(t) => setItem(item.id, { description: t })} />
              <Field label="Amount" value={item.amount} placeholder="0.00" keyboardType="decimal-pad" onChangeText={(t) => setItem(item.id, { amount: decimal(t) })} />
            </View>
          ))}
        </Card>

        <Card title="Fees & GST">
          <Field label="Service fees %" hint={`= ${money(totals.serviceFee)}`} value={inv.serviceFeePercent} placeholder="0" keyboardType="decimal-pad" onChangeText={(t) => set('serviceFeePercent', percent(t))} />
          <Segmented<TaxMode> label="GST" value={inv.taxMode} onChange={(v) => set('taxMode', v)}
            options={[{ value: 'none', label: 'No GST' }, { value: 'cgst_sgst', label: 'CGST+SGST' }, { value: 'igst', label: 'IGST' }]} />
          {inv.taxMode === 'cgst_sgst' && (
            <Row>
              <Field label="CGST %" hint={`= ${money(totals.cgst)}`} value={inv.cgstPercent} keyboardType="decimal-pad" onChangeText={(t) => set('cgstPercent', percent(t))} />
              <Field label="SGST %" hint={`= ${money(totals.sgst)}`} value={inv.sgstPercent} keyboardType="decimal-pad" onChangeText={(t) => set('sgstPercent', percent(t))} />
            </Row>
          )}
          {inv.taxMode === 'igst' && (
            <Field label="IGST %" hint={`= ${money(totals.igst)}`} value={inv.igstPercent} keyboardType="decimal-pad" onChangeText={(t) => set('igstPercent', percent(t))} />
          )}
          <Select label="Terms and Condition" value={inv.terms} onChange={(v) => set('terms', v)} options={termsOptions.map((t) => ({ value: t, label: t }))} />
        </Card>

        <Card title="Summary">
          {[
            ['Gross Amount', totals.gross],
            ['Service fees', totals.serviceFee],
            ['Total Taxable Value', totals.taxable],
            ...(inv.taxMode === 'cgst_sgst' ? [['CGST', totals.cgst], ['SGST', totals.sgst]] : []),
            ...(inv.taxMode === 'igst' ? [['IGST', totals.igst]] : []),
          ].map(([label, value]) => (
            <View key={label as string} style={st.sumRow}><Text style={st.muted}>{label}</Text><Text style={st.sumValue}>{money(value as number)}</Text></View>
          ))}
          <View style={[st.sumRow, st.grandRow]}><Text style={st.grand}>Grand Total</Text><Text style={st.grand}>{money(totals.grandTotal)}</Text></View>
          <Field
            label="Amount in words"
            hint={inv.amountInWordsOverride?.trim() ? 'Manual' : 'Automatic'}
            multiline
            style={st.words}
            value={inv.amountInWordsOverride?.trim() ? inv.amountInWordsOverride : totals.amountInWords}
            onChangeText={(t) => set('amountInWordsOverride', t === totals.amountInWords ? '' : t)}
          />
          {inv.amountInWordsOverride?.trim() ? (
            <Pressable hitSlop={8} onPress={() => set('amountInWordsOverride', '')}>
              <Text style={st.link}>Use automatic wording</Text>
            </Pressable>
          ) : null}
        </Card>
      </ScrollView>

      <View style={[st.bar, { paddingBottom: 12 + insets.bottom }]}>
        <View style={{ flex: 1 }}>
          <Text style={st.muted}>{dirty ? 'Unsaved changes' : 'Saved'}</Text>
          <Text style={st.barTotal} numberOfLines={1}>{money(totals.grandTotal)}</Text>
        </View>
        <Button title="Preview" disabled={busy} onPress={() => run(() => printPreview(inv, settings))} />
        <Button title={busy ? 'Working…' : 'Save & PDF'} variant="primary" disabled={busy}
          onPress={() => run(async () => { if (await save()) await sharePdf(inv, settings); })} />
      </View>
    </KeyboardAvoidingView>
  );
}

const st = StyleSheet.create({
  headerBtn: { color: '#fff', fontSize: 16, fontWeight: '600' },
  link: { color: colors.accentStrong, fontWeight: '600' },
  item: { borderWidth: 1, borderColor: colors.border, borderRadius: 10, padding: 12, gap: 10, backgroundColor: '#fbfcfd' },
  itemHead: { flexDirection: 'row', justifyContent: 'space-between' },
  itemNo: { fontWeight: '700', color: colors.accentStrong },
  muted: { color: colors.muted, fontSize: 13 },
  warn: { color: '#9a6200', fontSize: 13 },
  sumRow: { flexDirection: 'row', justifyContent: 'space-between' },
  sumValue: { color: colors.text, fontVariant: ['tabular-nums'] },
  grandRow: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border, paddingTop: 10 },
  grand: { fontSize: 17, fontWeight: '800', color: colors.text },
  words: { fontStyle: 'italic', color: '#3c4855' },
  bar: { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: '#fff', borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border, paddingHorizontal: 16, paddingTop: 12, flexDirection: 'row', alignItems: 'center', gap: 10 },
  barTotal: { fontSize: 18, fontWeight: '800', color: colors.text },
});
