import { useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { sortedClients } from '@invoicemaker/core';
import { useData } from '../lib/DataContext';
import { Button, colors } from '../components/ui';

export default function ClientsScreen() {
  const { data } = useData();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [query, setQuery] = useState('');

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return sortedClients(data!).filter((c) => !q || [c.company, c.contactName, c.gstin, c.address].some((v) => v.toLowerCase().includes(q)));
  }, [data, query]);

  return (
    <View style={{ flex: 1 }}>
      <FlatList
        data={rows}
        keyExtractor={(c) => c.id}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: 16, paddingBottom: 110 + insets.bottom }}
        ListHeaderComponent={
          data!.clients.length > 0 ? (
            <TextInput style={st.search} placeholder="Search company, client, GST…" placeholderTextColor="#9aa5b1" value={query} onChangeText={setQuery} clearButtonMode="while-editing" />
          ) : undefined
        }
        ListEmptyComponent={
          <View style={st.empty}>
            <Text style={st.emptyTitle}>{query ? 'No matches' : 'No saved clients yet'}</Text>
            <Text style={[st.muted, { textAlign: 'center' }]}>
              {query ? `Nothing matches “${query}”.` : 'Clients are saved automatically when you save an invoice, or add one here.'}
            </Text>
          </View>
        }
        renderItem={({ item }) => (
          <Pressable style={({ pressed }) => [st.row, pressed && { opacity: 0.7 }]} onPress={() => router.push({ pathname: '/client/[id]', params: { id: item.id } })}>
            <Text style={st.company} numberOfLines={1}>{item.company}</Text>
            {item.contactName ? <Text style={st.text} numberOfLines={1}>{item.contactName}</Text> : null}
            {item.address ? <Text style={st.muted} numberOfLines={1}>{item.address.replace(/\s+/g, ' ')}</Text> : null}
            {item.gstin ? <Text style={st.muted}>GST {item.gstin}</Text> : null}
          </Pressable>
        )}
      />
      <View style={[st.fabWrap, { bottom: 20 + insets.bottom }]}>
        <Button title="+ Add client" variant="primary" onPress={() => router.push({ pathname: '/client/[id]', params: { id: 'new' } })} style={st.fab} />
      </View>
    </View>
  );
}

const st = StyleSheet.create({
  search: { backgroundColor: '#fff', borderWidth: 1, borderColor: colors.border, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, fontSize: 15, marginBottom: 12, color: colors.text },
  row: { backgroundColor: '#fff', borderRadius: 12, padding: 14, marginBottom: 10, gap: 2, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
  company: { color: colors.accentStrong, fontWeight: '700', fontSize: 15 },
  text: { color: colors.text, fontSize: 14 },
  muted: { color: colors.muted, fontSize: 13 },
  empty: { alignItems: 'center', padding: 40, gap: 8 },
  emptyTitle: { fontSize: 18, fontWeight: '700', color: colors.text },
  fabWrap: { position: 'absolute', left: 16, right: 16 },
  fab: { paddingVertical: 15, borderRadius: 12, shadowColor: '#000', shadowOpacity: 0.15, shadowRadius: 8, shadowOffset: { width: 0, height: 3 }, elevation: 4 },
});
