import { useCallback, useEffect, useState } from 'react';
import { Alert, ScrollView, Text, View, ActivityIndicator } from 'react-native';
import { RoleTabs } from '../../components/RoleTabs';
import { Button, Field, s } from '../../components/ui';
import { useAuth } from '../../lib/auth';
import { supabase } from '../../lib/supabase';

type Status = 'loading' | 'form' | 'pending' | 'approved';

export default function ProviderLayout() {
  const { profile } = useAuth();
  const [status, setStatus] = useState<Status>('loading');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({ business_name: '', area: '', address: '', phone: '' });
  const set = (key: keyof typeof form) => (value: string) => setForm((f) => ({ ...f, [key]: value }));

  const check = useCallback(async () => {
    if (!profile) return;
    setBusy(true);
    setError('');
    const { data, error } = await supabase
      .from('providers').select('is_approved').eq('owner_id', profile.id).maybeSingle();
    setBusy(false);
    if (error) return setError(error.message);
    setStatus(!data ? 'form' : data.is_approved ? 'approved' : 'pending');
  }, [profile?.id]);

  useEffect(() => { check(); }, [check]);

  async function register() {
    const values = {
      business_name: form.business_name.trim(),
      area: form.area.trim(),
      address: form.address.trim(),
      phone: form.phone.trim(),
    };
    if (Object.values(values).some((v) => !v)) return Alert.alert('Fill all the fields');
    if (!/^[6-9]\d{9}$/.test(values.phone)) return Alert.alert('Enter a 10-digit mobile number');
    setBusy(true);
    const { error } = await supabase.from('providers').insert(values);
    setBusy(false);
    // 23505 = already registered, so just read the existing row
    if (error && error.code !== '23505') return Alert.alert('Registration failed', error.message);
    check();
  }

  const logout = <Button title="Log out" onPress={() => supabase.auth.signOut()} />;

  if (status === 'approved') {
    return <RoleTabs tabs={[
      { name: 'index', title: 'Orders', icon: 'receipt' },
      { name: 'menu', title: 'Menu', icon: 'restaurant' },
      { name: 'plans', title: 'Plans', icon: 'calendar' },
      { name: 'profile', title: 'Profile', icon: 'person' },
    ]} />;
  }

  if (status === 'loading') {
    return (
      <View style={s.screen}>
        {error ? (
          <>
            <Text style={s.note}>Could not load your registration. {error}</Text>
            <Button title="Try again" onPress={check} busy={busy} />
            {logout}
          </>
        ) : <ActivityIndicator size="large" />}
      </View>
    );
  }

  if (status === 'pending') {
    return (
      <View style={s.screen}>
        <Text style={s.title}>Waiting for approval</Text>
        <Text style={s.note}>Your tiffin service is registered. You can start once it is approved.</Text>
        {!!error && <Text style={s.note}>Could not check. {error}</Text>}
        <Button title="Check again" onPress={check} busy={busy} />
        {logout}
      </View>
    );
  }

  return (
    <ScrollView contentContainerStyle={[s.screen, { flex: 0, flexGrow: 1 }]} keyboardShouldPersistTaps="handled">
      <Text style={s.title}>Register your tiffin service</Text>
      <Field placeholder="Business name" value={form.business_name} onChangeText={set('business_name')} />
      <Field placeholder="Area in Nadiad" value={form.area} onChangeText={set('area')} />
      <Field placeholder="Full address" value={form.address} onChangeText={set('address')} multiline />
      <Field placeholder="Mobile number" value={form.phone} onChangeText={set('phone')} keyboardType="phone-pad" maxLength={10} />
      <Button title="Register" onPress={register} busy={busy} />
      {logout}
    </ScrollView>
  );
}
