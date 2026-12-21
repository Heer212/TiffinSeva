import { Link } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, ScrollView, Text, View } from 'react-native';
import { Button, color, Field, s } from '../../components/ui';
import { supabase } from '../../lib/supabase';

const roles = [['customer', 'I want tiffin'], ['provider', 'I sell tiffin']] as const;

export default function Signup() {
  const [role, setRole] = useState<'customer' | 'provider'>('customer');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);

  async function signup() {
    if (!name.trim()) return Alert.alert('Enter your name');
    if (!/^[6-9]\d{9}$/.test(phone)) return Alert.alert('Enter a 10-digit mobile number');
    if (password.length < 6) return Alert.alert('Password needs at least 6 characters');
    setBusy(true);
    const { data, error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: { data: { role, name: name.trim(), phone } },
    });
    setBusy(false);
    if (error) Alert.alert('Signup failed', error.message);
    else if (!data.session) Alert.alert('Check your email', 'Confirm your address, then log in.');
  }

  return (
    <ScrollView contentContainerStyle={[s.screen, { flex: 0, flexGrow: 1 }]} keyboardShouldPersistTaps="handled">
      <Text style={s.title}>Create account</Text>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {roles.map(([value, label]) => (
          <Pressable key={value} onPress={() => setRole(value)} accessibilityState={{ selected: role === value }}
            style={[s.input, { flex: 1, alignItems: 'center' }, role === value && { borderColor: color.brand, borderWidth: 2 }]}>
            <Text style={{ color: color.text }}>{label}</Text>
          </Pressable>
        ))}
      </View>
      <Field placeholder="Name" value={name} onChangeText={setName} />
      <Field placeholder="Mobile number" value={phone} onChangeText={setPhone} keyboardType="phone-pad" maxLength={10} />
      <Field placeholder="Email" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" />
      <Field placeholder="Password" value={password} onChangeText={setPassword} secureTextEntry />
      <Button title="Sign up" onPress={signup} busy={busy} />
      <Link href="/login" style={s.link}>Already have an account? Log in</Link>
    </ScrollView>
  );
}
