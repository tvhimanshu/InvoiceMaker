import { useState, type ReactNode } from 'react';
import {
  FlatList,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputProps,
  type ViewStyle,
} from 'react-native';
import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { dateToIso, formatDate, isoToDate, type DateFormat, type SavedClient } from '@invoicemaker/core';

export const colors = {
  bg: '#f4f6f8',
  surface: '#ffffff',
  border: '#dde3e9',
  text: '#17212b',
  muted: '#6b7785',
  accent: '#1fa6ae',
  accentStrong: '#158891',
  accentSoft: '#e6f6f7',
  danger: '#d64545',
  dark: '#102a33',
};

export function Card({ title, right, children, style }: { title?: string; right?: ReactNode; children: ReactNode; style?: ViewStyle }) {
  return (
    <View style={[s.card, style]}>
      {(title || right) && (
        <View style={s.cardHead}>
          {title ? <Text style={s.cardTitle}>{title}</Text> : <View />}
          {right}
        </View>
      )}
      <View style={{ gap: 12 }}>{children}</View>
    </View>
  );
}

export function Label({ children, hint }: { children: string; hint?: string }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 5 }}>
      <Text style={s.label}>{children}</Text>
      {hint ? <Text style={s.hint} numberOfLines={1}>{hint}</Text> : null}
    </View>
  );
}

export function Field({ label, hint, style, ...props }: TextInputProps & { label: string; hint?: string }) {
  return (
    <View style={{ flex: 1 }}>
      <Label hint={hint}>{label}</Label>
      <TextInput placeholderTextColor="#9aa5b1" style={[s.input, props.multiline && s.multiline, style]} {...props} />
    </View>
  );
}

export function Row({ children }: { children: ReactNode }) {
  return <View style={{ flexDirection: 'row', gap: 10 }}>{children}</View>;
}

export function Segmented<T extends string>({ label, hint, value, options, onChange }: { label?: string; hint?: string; value: T; options: { value: T; label: string }[]; onChange(v: T): void }) {
  return (
    <View style={{ flex: 1 }}>
      {label ? <Label hint={hint}>{label}</Label> : null}
      <View style={s.segmented}>
        {options.map((o, i) => {
          const on = o.value === value;
          return (
            <Pressable
              key={o.value}
              accessibilityRole="radio"
              accessibilityState={{ selected: on }}
              onPress={() => onChange(o.value)}
              style={[s.segment, i > 0 && s.segmentDivider, on && s.segmentOn]}
            >
              <Text style={[s.segmentText, on && s.segmentTextOn]} numberOfLines={1}>{o.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

/** Dropdown replacement: a field that opens a bottom-sheet list. */
export function Select<T extends string>({ label, value, options, onChange, placeholder = 'Select…' }: {
  label: string;
  value: T;
  options: { value: T; label: string; sub?: string }[];
  onChange(v: T): void;
  placeholder?: string;
}) {
  const [open, setOpen] = useState(false);
  const insets = useSafeAreaInsets();
  const current = options.find((o) => o.value === value);
  return (
    <View style={{ flex: 1 }}>
      <Label>{label}</Label>
      <Pressable style={[s.input, s.select]} onPress={() => setOpen(true)} accessibilityRole="button">
        <Text style={[s.selectText, !current && { color: '#9aa5b1' }]} numberOfLines={1}>{current?.label ?? (value || placeholder)}</Text>
        <Text style={{ color: colors.muted }}>▾</Text>
      </Pressable>
      <Modal visible={open} transparent animationType="slide" onRequestClose={() => setOpen(false)}>
        <Pressable style={s.backdrop} onPress={() => setOpen(false)} />
        <View style={[s.sheet, { paddingBottom: insets.bottom + 12 }]}>
          <Text style={s.sheetTitle}>{label}</Text>
          <FlatList
            data={options}
            keyExtractor={(o) => o.value}
            renderItem={({ item }) => (
              <Pressable style={[s.option, item.value === value && s.optionOn]} onPress={() => { onChange(item.value); setOpen(false); }}>
                <Text style={[s.optionText, item.value === value && { color: colors.accentStrong, fontWeight: '600' }]}>{item.label}</Text>
                {item.sub ? <Text style={s.hint}>{item.sub}</Text> : null}
              </Pressable>
            )}
          />
        </View>
      </Modal>
    </View>
  );
}

export function DateField({ label, value, format, onChange }: { label: string; value: string; format: DateFormat; onChange(iso: string): void }) {
  const [iosOpen, setIosOpen] = useState(false);
  const date = isoToDate(value) ?? new Date();
  const open = () => {
    if (Platform.OS === 'android') {
      DateTimePickerAndroid.open({ value: date, mode: 'date', onValueChange: (_e, d) => d && onChange(dateToIso(d)) });
    } else {
      setIosOpen((v) => !v);
    }
  };
  return (
    <View style={{ flex: 1 }}>
      <Label>{label}</Label>
      <Pressable style={[s.input, s.select]} onPress={open} accessibilityRole="button">
        <Text style={s.selectText}>{formatDate(value, format)}</Text>
        <Text style={{ color: colors.muted }}>📅</Text>
      </Pressable>
      {Platform.OS === 'ios' && iosOpen && (
        <DateTimePicker value={date} mode="date" display="inline" onValueChange={(_e, d) => { if (d) onChange(dateToIso(d)); setIosOpen(false); }} />
      )}
    </View>
  );
}

/** Bottom sheet listing saved clients, with search. */
export function ClientPicker({ visible, clients, onPick, onClose }: { visible: boolean; clients: SavedClient[]; onPick(c: SavedClient): void; onClose(): void }) {
  const insets = useSafeAreaInsets();
  const [query, setQuery] = useState('');
  const q = query.trim().toLowerCase();
  const rows = clients.filter((c) => !q || [c.company, c.contactName, c.gstin].some((v) => v.toLowerCase().includes(q)));
  const close = () => { setQuery(''); onClose(); };
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={close}>
      <Pressable style={s.backdrop} onPress={close} />
      <View style={[s.sheet, { paddingBottom: insets.bottom + 12, maxHeight: '75%' }]}>
        <Text style={s.sheetTitle}>Saved clients</Text>
        {clients.length > 6 && (
          <TextInput style={[s.input, { marginHorizontal: 18, marginBottom: 10 }]} placeholder="Search…" placeholderTextColor="#9aa5b1" value={query} onChangeText={setQuery} />
        )}
        <FlatList
          data={rows}
          keyExtractor={(c) => c.id}
          keyboardShouldPersistTaps="handled"
          ListEmptyComponent={<Text style={[s.hint, { padding: 18 }]}>No clients match.</Text>}
          renderItem={({ item }) => (
            <Pressable style={({ pressed }) => [s.option, pressed && s.optionOn]} onPress={() => { onPick(item); close(); }}>
              <Text style={s.optionText}>{item.company}</Text>
              {item.contactName || item.address ? (
                <Text style={[s.hint, { marginLeft: 0, marginTop: 2 }]} numberOfLines={1}>{[item.contactName, item.address.replace(/\s+/g, ' ')].filter(Boolean).join(' · ')}</Text>
              ) : null}
            </Pressable>
          )}
        />
      </View>
    </Modal>
  );
}

export function Button({ title, onPress, variant = 'default', disabled, style }: {
  title: string;
  onPress(): void;
  variant?: 'default' | 'primary' | 'danger' | 'ghost';
  disabled?: boolean;
  style?: ViewStyle;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [s.btn, variant === 'primary' && s.btnPrimary, variant === 'ghost' && s.btnGhost, pressed && { opacity: 0.75 }, disabled && { opacity: 0.45 }, style]}
    >
      <Text style={[s.btnText, variant === 'primary' && { color: '#fff' }, variant === 'danger' && { color: colors.danger }, variant === 'ghost' && { color: colors.accentStrong }]}>{title}</Text>
    </Pressable>
  );
}

const s = StyleSheet.create({
  card: { backgroundColor: colors.surface, borderRadius: 12, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border, padding: 16, marginBottom: 14 },
  cardHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  cardTitle: { fontSize: 16, fontWeight: '700', color: colors.text },
  label: { fontSize: 12.5, fontWeight: '600', color: '#3c4855' },
  hint: { fontSize: 11.5, color: colors.muted, flexShrink: 1, marginLeft: 8 },
  input: { borderWidth: 1, borderColor: colors.border, borderRadius: 9, paddingHorizontal: 12, paddingVertical: Platform.OS === 'ios' ? 11 : 8, fontSize: 15, color: colors.text, backgroundColor: '#fff' },
  multiline: { minHeight: 80, textAlignVertical: 'top' },
  select: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44 },
  selectText: { fontSize: 15, color: colors.text, flex: 1, marginRight: 8 },
  segmented: { flexDirection: 'row', borderWidth: 1, borderColor: colors.border, borderRadius: 9, overflow: 'hidden', backgroundColor: '#fff' },
  segment: { flex: 1, paddingVertical: 11, paddingHorizontal: 6, alignItems: 'center' },
  segmentDivider: { borderLeftWidth: 1, borderLeftColor: colors.border },
  segmentOn: { backgroundColor: colors.accentSoft },
  segmentText: { fontSize: 13.5, color: colors.muted },
  segmentTextOn: { color: colors.accentStrong, fontWeight: '700' },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.35)' },
  sheet: { backgroundColor: '#fff', borderTopLeftRadius: 16, borderTopRightRadius: 16, maxHeight: '65%', paddingTop: 16 },
  sheetTitle: { fontSize: 16, fontWeight: '700', paddingHorizontal: 18, marginBottom: 8, color: colors.text },
  option: { paddingHorizontal: 18, paddingVertical: 14, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  optionOn: { backgroundColor: colors.accentSoft },
  optionText: { fontSize: 15, color: colors.text },
  btn: { borderWidth: 1, borderColor: colors.border, backgroundColor: '#fff', borderRadius: 10, paddingVertical: 12, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center' },
  btnPrimary: { backgroundColor: colors.accent, borderColor: colors.accent },
  btnGhost: { borderColor: 'transparent', backgroundColor: 'transparent', paddingHorizontal: 8 },
  btnText: { fontSize: 15, fontWeight: '600', color: colors.text },
});
