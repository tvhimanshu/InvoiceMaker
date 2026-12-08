import { useEffect, useState } from 'react';
import { Alert, BackHandler, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { emptyClient, removeClient, uid, upsertClient, validateClient, type SavedClient } from '@invoicemaker/core';
import { useData } from '../../lib/DataContext';
import { Button, Card, Field, Row, colors } from '../../components/ui';

export default function ClientEditScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, update } = useData();
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const isNew = id === 'new';
  const [initial] = useState<SavedClient | null>(() =>
    isNew ? { id: uid(), updatedAt: '', ...emptyClient() } : data!.clients.find((c) => c.id === id) ?? null,
  );
  const [client, setClient] = useState<SavedClient>(initial ?? { id: uid(), updatedAt: '', ...emptyClient() });
  const [busy, setBusy] = useState(false);
  const dirty = JSON.stringify(client) !== JSON.stringify(initial);
  const invoiceCount = data!.invoices.filter((i) => i.client.company.trim().toLowerCase() === client.company.trim().toLowerCase()).length;

  const leave = () => {
    if (!dirty) return router.back();
    Alert.alert('Discard changes?', 'This client has unsaved changes.', [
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

  if (!initial) return <View style={{ padding: 24 }}><Text>Client not found.</Text></View>;

  const set = (key: keyof SavedClient, value: string) => setClient((c) => ({ ...c, [key]: value }));

  const save = async () => {
    const errors = validateClient(client, data!);
    if (errors.length) return Alert.alert('Please check the client', errors.join('\n'));
    setBusy(true);
    try {
      await update(upsertClient(data!, client));
      router.back();
    } catch (e) {
      Alert.alert('Could not save', String(e));
    } finally {
      setBusy(false);
    }
  };

  const remove = () =>
    Alert.alert('Delete client?', `${initial.company} will be removed from saved clients. Existing invoices are not changed.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: async () => { await update(removeClient(data!, initial.id)); router.back(); } },
    ]);

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={90}>
      <Stack.Screen
        options={{
          title: isNew ? 'New client' : 'Edit client',
          gestureEnabled: !dirty,
          headerLeft: () => <Pressable hitSlop={10} onPress={leave} style={{ marginRight: 20 }}><Text style={st.headerBtn}>‹ Back</Text></Pressable>,
          headerRight: () => <Pressable hitSlop={10} disabled={busy} onPress={save}><Text style={st.headerBtn}>Save</Text></Pressable>,
        }}
      />
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 + insets.bottom }} keyboardShouldPersistTaps="handled">
        <Card title="Bill to">
          <Field label="Company" value={client.company} placeholder="Company name" autoFocus={isNew} onChangeText={(t) => set('company', t)} />
          <Field label="Address" value={client.address} placeholder="Address, country" multiline onChangeText={(t) => set('address', t)} />
          <Row>
            <Field label="Client" value={client.contactName} placeholder="Client name" onChangeText={(t) => set('contactName', t)} />
            <Field label="GST Number" value={client.gstin} placeholder="GST Number" autoCapitalize="characters" onChangeText={(t) => set('gstin', t.toUpperCase())} />
          </Row>
        </Card>

        <View style={{ gap: 10 }}>
          <Button title={busy ? 'Saving…' : 'Save client'} variant="primary" disabled={busy} onPress={save} />
          {!isNew && (
            <Button
              title="New invoice for this client"
              disabled={dirty}
              onPress={() => router.replace({ pathname: '/invoice/[id]', params: { id: 'new', client: initial.id } })}
            />
          )}
          {!isNew && <Button title="Delete client" variant="danger" onPress={remove} />}
          {!isNew && <Text style={st.muted}>{invoiceCount === 1 ? '1 invoice' : `${invoiceCount} invoices`} for this company.{dirty ? ' Save changes before starting an invoice.' : ''}</Text>}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const st = StyleSheet.create({
  headerBtn: { color: '#fff', fontSize: 16, fontWeight: '600' },
  muted: { color: colors.muted, fontSize: 13, textAlign: 'center', marginTop: 4 },
});
