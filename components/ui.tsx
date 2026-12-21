import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';
import { useAuth } from '../lib/auth';
import { supabase } from '../lib/supabase';

export const color = { brand: '#1F6F54', bg: '#F6F8F7', text: '#17231E', muted: '#66756E', line: '#D5DDD9' };

export function Field(props: TextInputProps) {
  return <TextInput style={s.input} placeholderTextColor={color.muted} accessibilityLabel={props.placeholder} {...props} />;
}

export function Button({ title, onPress, busy }: { title: string; onPress: () => void; busy?: boolean }) {
  return (
    <Pressable style={[s.button, busy && { opacity: 0.6 }]} onPress={onPress} disabled={busy} accessibilityRole="button">
      {busy ? <ActivityIndicator color="#fff" /> : <Text style={s.buttonText}>{title}</Text>}
    </Pressable>
  );
}

export function Placeholder({ title, note }: { title: string; note: string }) {
  return (
    <View style={s.screen}>
      <Text style={s.title}>{title}</Text>
      <Text style={s.note}>{note}</Text>
    </View>
  );
}

export function ProfileScreen() {
  const { profile } = useAuth();
  return (
    <View style={s.screen}>
      <Text style={s.title}>{profile?.name || 'Profile'}</Text>
      <Text style={s.note}>{profile?.phone}</Text>
      <Button title="Log out" onPress={() => supabase.auth.signOut()} />
    </View>
  );
}

export const s = StyleSheet.create({
  screen: { flex: 1, justifyContent: 'center', padding: 24, gap: 12, backgroundColor: color.bg },
  title: { fontSize: 26, fontWeight: '700', color: color.text },
  note: { fontSize: 15, color: color.muted },
  input: { borderWidth: 1, borderColor: color.line, borderRadius: 8, padding: 14, fontSize: 16, color: color.text, backgroundColor: '#fff' },
  button: { backgroundColor: color.brand, borderRadius: 8, padding: 15, alignItems: 'center' },
  buttonText: { color: '#fff', fontSize: 16, fontWeight: '600' },
  link: { color: color.brand, textAlign: 'center', padding: 10, fontSize: 15 },
});
