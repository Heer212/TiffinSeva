import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, Switch, Text, View } from 'react-native';
import { useAuth } from '../lib/auth';
import { supabase } from '../lib/supabase';
import { Button, color, Field, s } from './ui';

const PHONE = /^[6-9]\d{9}$/;
type Business = { business_name: string; area: string; address: string; phone: string; is_open: boolean };

export default function Profile() {
  const { session, profile, retry } = useAuth();
  const [name, setName] = useState(profile?.name ?? '');
  const [phone, setPhone] = useState(profile?.phone ?? '');
  const [business, setBusiness] = useState<Business | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const isProvider = profile?.role === 'provider';

  const load = useCallback(async () => {
    if (!isProvider || !profile) return;
    setError('');
    const { data, error } = await supabase.from('providers')
      .select('business_name,area,address,phone,is_open').eq('owner_id', profile.id).single();
    if (error) setError(error.message);
    else setBusiness(data);
  }, [isProvider, profile?.id]);

  useEffect(() => { load(); }, [load]);

  const set = (change: Partial<Business>) => setBusiness((b) => (b ? { ...b, ...change } : b));

  async function save() {
    if (!profile) return;
    if (!name.trim()) return Alert.alert('Enter your name');
    if (!PHONE.test(phone)) return Alert.alert('Enter a 10-digit mobile number');
    if (business) {
      if (![business.business_name, business.area, business.address].every((v) => v.trim()))
        return Alert.alert('Fill all the business fields');
      if (!PHONE.test(business.phone)) return Alert.alert('Enter a 10-digit business number');
    }
    setBusy(true);
    let result = await supabase.from('profiles').update({ name: name.trim(), phone }).eq('id', profile.id);
    if (!result.error && business) {
      result = await supabase.from('providers').update(business).eq('owner_id', profile.id);
    }
    setBusy(false);
    if (result.error) return Alert.alert('Could not save', result.error.message);
    retry();
    Alert.alert('Saved');
  }

  function logout() {
    Alert.alert('Log out?', '', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Log out', style: 'destructive', onPress: async () => {
          const { error } = await supabase.auth.signOut({ scope: 'local' });
          if (error) Alert.alert('Could not log out', error.message);
        },
      },
    ]);
  }

  const label = (text: string) => <Text style={s.note}>{text}</Text>;

  return (
    <ScrollView style={{ backgroundColor: color.bg }} contentContainerStyle={{ padding: 24, gap: 8 }} keyboardShouldPersistTaps="handled">
      <Text style={s.title}>{profile?.name || 'My profile'}</Text>
      <Text style={s.note}>{session?.user.email}, {profile?.role}</Text>
      {label('Name')}
      <Field placeholder="Name" value={name} onChangeText={setName} />
      {label('Mobile number')}
      <Field placeholder="Mobile number" value={phone} onChangeText={setPhone} keyboardType="phone-pad" maxLength={10} />

      {isProvider && (error ? (
        <View style={{ gap: 8 }}>
          {label(`Could not load business details. ${error}`)}
          <Button title="Try again" onPress={load} />
        </View>
      ) : !business ? <ActivityIndicator /> : (
        <View style={{ gap: 8, marginTop: 16 }}>
          <Text style={{ fontSize: 20, fontWeight: '700', color: color.text }}>Tiffin service</Text>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <Text style={{ fontSize: 16, color: color.text }}>{business.is_open ? 'Taking orders' : 'Closed'}</Text>
            <Switch value={business.is_open} onValueChange={(is_open) => set({ is_open })} />
          </View>
          {label('Business name')}
          <Field placeholder="Business name" value={business.business_name} onChangeText={(business_name) => set({ business_name })} />
          {label('Area')}
          <Field placeholder="Area" value={business.area} onChangeText={(area) => set({ area })} />
          {label('Address')}
          <Field placeholder="Address" value={business.address} onChangeText={(address) => set({ address })} multiline />
          {label('Business number')}
          <Field placeholder="Business number" value={business.phone} onChangeText={(v) => set({ phone: v })} keyboardType="phone-pad" maxLength={10} />
        </View>
      ))}

      <View style={{ gap: 8, marginTop: 16 }}>
        <Button title="Save changes" onPress={save} busy={busy} />
        <Text style={s.link} onPress={logout}>Log out</Text>
      </View>
    </ScrollView>
  );
}
