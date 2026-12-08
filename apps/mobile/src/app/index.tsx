import { useMemo, useState } from 'react';
import { Alert, FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Stack, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { computeTotals, formatDate, formatMoneyWithSymbol, removeInvoice, type Invoice } from '@invoicemaker/core';
import { useData } from '../lib/DataContext';
import { Button, colors } from '../components/ui';
import { UpdateBanner } from '../components/UpdatePrompt';

export default function InvoiceListScreen() {
  const { data, update } = useData();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [query, setQuery] = useState('');

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return [...data!.invoices]
      .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt))
      .filter((i) => !q || [i.invoiceNo, i.refNo, i.client.company, i.client.contactName].some((v) => v.toLowerCase().includes(q)));
  }, [data, query]);

  const actions = (invoice: Invoice) =>
    Alert.alert(invoice.invoiceNo, invoice.client.company, [
      { text: 'Duplicate', onPress: () => router.push({ pathname: '/invoice/[id]', params: { id: 'new', from: invoice.id } }) },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () =>
          Alert.alert('Delete invoice?', `${invoice.invoiceNo} will be removed. This cannot be undone.`, [
            { text: 'Cancel', style: 'cancel' },
            { text: 'Delete', style: 'destructive', onPress: () => update(removeInvoice(data!, invoice.id)) },
          ]),
      },
      { text: 'Cancel', style: 'cancel' },
    ]);

  return (
    <View style={{ flex: 1 }}>
      <Stack.Screen
        options={{
          headerRight: () => (
            <View style={{ flexDirection: 'row', gap: 22 }}>
              <Pressable hitSlop={10} onPress={() => router.push('/clients')}><Text style={st.headerBtn}>Clients</Text></Pressable>
              <Pressable hitSlop={10} onPress={() => router.push('/settings')}><Text style={st.headerBtn}>Settings</Text></Pressable>
            </View>
          ),
        }}
      />
      <FlatList
        data={rows}
        keyExtractor={(i) => i.id}
        contentContainerStyle={{ padding: 16, paddingBottom: 110 + insets.bottom }}
        ListHeaderComponent={
          <>
            <UpdateBanner />
            {data!.invoices.length > 0 && (
              <TextInput style={st.search} placeholder="Search number, company, client…" placeholderTextColor="#9aa5b1" value={query} onChangeText={setQuery} clearButtonMode="while-editing" />
            )}
          </>
        }
        ListEmptyComponent={
          <View style={st.empty}>
            <Text style={st.emptyTitle}>{query ? 'No matches' : 'No invoices yet'}</Text>
            <Text style={st.muted}>{query ? `Nothing matches “${query}”.` : 'Tap “New invoice” to create one. Check your company and bank details in Settings first.'}</Text>
          </View>
        }
        renderItem={({ item }) => (
          <Pressable
            style={({ pressed }) => [st.row, pressed && { opacity: 0.7 }]}
            onPress={() => router.push({ pathname: '/invoice/[id]', params: { id: item.id } })}
            onLongPress={() => actions(item)}
          >
            <View style={{ flex: 1 }}>
              <Text style={st.no}>{item.invoiceNo}</Text>
              <Text style={st.company} numberOfLines={1}>{item.client.company || '—'}</Text>
              <Text style={st.muted}>{formatDate(item.date, item.dateFormat)}</Text>
            </View>
            <View style={{ alignItems: 'flex-end', gap: 6 }}>
              <Text style={st.total}>{formatMoneyWithSymbol(computeTotals(item).grandTotal, item.currency)}</Text>
              <Pressable hitSlop={10} onPress={() => actions(item)}><Text style={st.more}>•••</Text></Pressable>
            </View>
          </Pressable>
        )}
      />
      <View style={[st.fabWrap, { bottom: 20 + insets.bottom }]}>
        <Button title="+ New invoice" variant="primary" onPress={() => router.push({ pathname: '/invoice/[id]', params: { id: 'new' } })} style={st.fab} />
      </View>
    </View>
  );
}

const st = StyleSheet.create({
  headerBtn: { color: '#fff', fontSize: 15, fontWeight: '600' },
  search: { backgroundColor: '#fff', borderWidth: 1, borderColor: colors.border, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, fontSize: 15, marginBottom: 12, color: colors.text },
  row: { backgroundColor: '#fff', borderRadius: 12, padding: 14, marginBottom: 10, flexDirection: 'row', borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
  no: { color: colors.accentStrong, fontWeight: '700', fontSize: 15 },
  company: { color: colors.text, fontSize: 15, marginVertical: 2 },
  muted: { color: colors.muted, fontSize: 13, textAlign: 'left' },
  total: { fontWeight: '700', fontSize: 15, color: colors.text },
  more: { color: colors.muted, fontSize: 16, letterSpacing: 1 },
  empty: { alignItems: 'center', padding: 40, gap: 8 },
  emptyTitle: { fontSize: 18, fontWeight: '700', color: colors.text },
  fabWrap: { position: 'absolute', left: 16, right: 16 },
  fab: { paddingVertical: 15, borderRadius: 12, shadowColor: '#000', shadowOpacity: 0.15, shadowRadius: 8, shadowOffset: { width: 0, height: 3 }, elevation: 4 },
});
