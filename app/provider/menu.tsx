import * as ImagePicker from 'expo-image-picker';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Pressable, ScrollView, Switch, Text, View } from 'react-native';
import { BannerSlot } from '../../components/BannerSlot';
import { DishImage } from '../../components/DishImage';
import { FilterChips } from '../../components/FilterChips';
import { SearchBar } from '../../components/SearchBar';
import { formatTime, TimeField } from '../../components/TimeField';
import { Button, color, Field, s } from '../../components/ui';
import { useAuth } from '../../lib/auth';
import { matches } from '../../lib/search';
import { supabase } from '../../lib/supabase';

const meals = ['breakfast', 'lunch', 'dinner'] as const;
const mealChips = [{ label: 'All meals', value: '' }, ...meals.map((m) => ({ label: m, value: m }))];
const stockChips = [{ label: 'All', value: '' }, { label: 'Available', value: 'yes' }, { label: 'Not available', value: 'no' }];

type Item = {
  id: string; name: string; description: string | null; meal_type: (typeof meals)[number];
  price: number; order_cutoff: string; delivery_time: string; available: boolean;
  image_url: string | null;
};
type Form = Omit<Item, 'id' | 'price' | 'description'> & { id?: string; price: string; description: string };

const empty: Form = { name: '', description: '', meal_type: 'lunch', price: '', order_cutoff: '', delivery_time: '', available: true, image_url: null };

export default function Menu() {
  const { profile } = useAuth();
  const [providerId, setProviderId] = useState('');
  const [items, setItems] = useState<Item[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [form, setForm] = useState<Form | null>(null);
  const [busy, setBusy] = useState(false);
  const [query, setQuery] = useState('');
  const [meal, setMeal] = useState('');
  const [stock, setStock] = useState('');

  const load = useCallback(async () => {
    if (!profile) return;
    setLoading(true);
    setError('');
    const provider = await supabase.from('providers').select('id').eq('owner_id', profile.id).single();
    if (provider.error) {
      setError(provider.error.message);
      return setLoading(false);
    }
    setProviderId(provider.data.id);
    // Filter by my provider: customers' view rules would also show other menus.
    const { data, error } = await supabase.from('menu_items').select('*')
      .eq('provider_id', provider.data.id).order('meal_type').order('name');
    if (error) setError(error.message);
    else setItems(data as Item[]);
    setLoading(false);
  }, [profile?.id]);

  useEffect(() => { load(); }, [load]);

  const set = (change: Partial<Form>) => setForm((f) => (f ? { ...f, ...change } : f));

  async function pickPhoto() {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 0.4,
    });
    // A picked photo is a local file until Save uploads it
    if (!result.canceled) set({ image_url: result.assets[0].uri });
  }

  async function upload(uri: string) {
    if (uri.startsWith('http')) return uri;
    const body = await (await fetch(uri)).arrayBuffer();
    const path = `${profile!.id}/${Date.now()}.jpg`;
    const bucket = supabase.storage.from('dish-images');
    const { error } = await bucket.upload(path, body, { contentType: 'image/jpeg' });
    if (error) throw error;
    return bucket.getPublicUrl(path).data.publicUrl;
  }

  async function save() {
    if (!form) return;
    const price = Number(form.price);
    if (!form.name.trim()) return Alert.alert('Enter the dish name');
    if (!/^\d{1,6}(\.\d{1,2})?$/.test(form.price) || price <= 0) return Alert.alert('Enter a price above 0');
    if (!form.order_cutoff || !form.delivery_time) return Alert.alert('Select both times');
    const values = {
      provider_id: providerId,
      name: form.name.trim(),
      description: form.description.trim() || null,
      meal_type: form.meal_type,
      price,
      order_cutoff: form.order_cutoff,
      delivery_time: form.delivery_time,
      available: form.available,
    };
    setBusy(true);
    let image_url = form.image_url;
    try {
      if (image_url) image_url = await upload(image_url);
    } catch (e) {
      setBusy(false);
      return Alert.alert('Could not upload photo', (e as Error).message);
    }
    const { error } = form.id
      ? await supabase.from('menu_items').update({ ...values, image_url }).eq('id', form.id)
      : await supabase.from('menu_items').insert({ ...values, image_url });
    setBusy(false);
    if (error) return Alert.alert('Could not save', error.message);
    setForm(null);
    load();
  }

  function remove(id: string, name: string) {
    Alert.alert('Delete dish?', name, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete', style: 'destructive', onPress: async () => {
          const { error } = await supabase.from('menu_items').delete().eq('id', id);
          if (error) return Alert.alert('Could not delete', error.message);
          load();
        },
      },
    ]);
  }

  if (form) {
    return (
      <ScrollView contentContainerStyle={[s.screen, { flex: 0, flexGrow: 1 }]} keyboardShouldPersistTaps="handled">
        <Text style={s.title}>{form.id ? 'Edit dish' : 'Add dish'}</Text>
        <Pressable style={{ alignItems: 'center' }} onPress={pickPhoto} disabled={busy} accessibilityRole="button">
          <DishImage url={form.image_url} size={140} />
          <Text style={s.link}>{form.image_url ? 'Change photo' : 'Add photo'}</Text>
        </Pressable>
        <Field placeholder="Name" value={form.name} onChangeText={(name) => set({ name })} />
        <Field placeholder="Description (optional)" value={form.description} onChangeText={(description) => set({ description })} multiline />
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {meals.map((meal) => (
            <Pressable key={meal} onPress={() => set({ meal_type: meal })} accessibilityState={{ selected: form.meal_type === meal }}
              style={[s.input, { flex: 1, alignItems: 'center' }, form.meal_type === meal && { borderColor: color.brand, borderWidth: 2 }]}>
              <Text style={{ color: color.text }}>{meal}</Text>
            </Pressable>
          ))}
        </View>
        <Field placeholder="Price (₹)" value={form.price} onChangeText={(price) => set({ price })} keyboardType="decimal-pad" />
        <TimeField label="Order before" value={form.order_cutoff} onChange={(order_cutoff) => set({ order_cutoff })} />
        <TimeField label="Delivery time" value={form.delivery_time} onChange={(delivery_time) => set({ delivery_time })} />
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Text style={{ color: color.text, fontSize: 16 }}>Available</Text>
          <Switch value={form.available} onValueChange={(available) => set({ available })} />
        </View>
        <Button title="Save dish" onPress={save} busy={busy} />
        <Text style={s.link} onPress={() => !busy && setForm(null)}>Cancel</Text>
      </ScrollView>
    );
  }

  if (loading) return <View style={s.screen}><ActivityIndicator size="large" /></View>;
  if (error) {
    return (
      <View style={s.screen}>
        <Text style={s.note}>Could not load the menu. {error}</Text>
        <Button title="Try again" onPress={load} />
      </View>
    );
  }

  const filtering = !!(query.trim() || meal || stock);
  const shown = items.filter((i) =>
    matches(query.trim(), i.name) && (!meal || i.meal_type === meal) && (!stock || i.available === (stock === 'yes')));

  return (
    <View style={{ flex: 1, backgroundColor: color.bg }}>
    {/* Banner stays at the top, away from buttons, to avoid accidental ad taps */}
    <BannerSlot />
    <View style={{ paddingHorizontal: 16, paddingTop: 12, gap: 8 }}>
      <SearchBar value={query} onChange={setQuery} placeholder="Search dish name" />
      <FilterChips options={mealChips} value={meal} onChange={setMeal} />
      <FilterChips options={stockChips} value={stock} onChange={setStock} />
      {filtering && <Text style={s.link} onPress={() => { setQuery(''); setMeal(''); setStock(''); }}>Clear filters</Text>}
    </View>
    <FlatList
      style={{ flex: 1 }}
      contentContainerStyle={{ padding: 16, gap: 12 }}
      keyboardShouldPersistTaps="handled"
      data={shown}
      keyExtractor={(item) => item.id}
      ListEmptyComponent={<Text style={[s.note, { textAlign: 'center', marginTop: 24 }]}>{filtering ? 'No results.' : 'No dishes yet. Add your first dish.'}</Text>}
      renderItem={({ item }) => (
        <View style={{ backgroundColor: '#fff', borderRadius: 10, padding: 14, gap: 4 }}>
          <DishImage url={item.image_url} />
          <Text style={{ fontSize: 18, fontWeight: '600', color: color.text }}>{item.name}  ₹{item.price}</Text>
          {!!item.description && <Text style={s.note}>{item.description}</Text>}
          <Text style={s.note}>{item.meal_type}, order before {formatTime(item.order_cutoff)}, delivery {formatTime(item.delivery_time)}</Text>
          {!item.available && <Text style={{ color: '#A33' }}>Not available</Text>}
          <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 8 }}>
            <Text style={s.link} onPress={() => setForm({
              ...item, price: String(item.price), description: item.description ?? '',
              order_cutoff: item.order_cutoff.slice(0, 5), delivery_time: item.delivery_time.slice(0, 5),
            })}>Edit</Text>
            <Text style={[s.link, { color: '#A33' }]} onPress={() => remove(item.id, item.name)}>Delete</Text>
          </View>
        </View>
      )}
    />
    <View style={{ padding: 16, borderTopWidth: 1, borderColor: color.line, backgroundColor: '#fff' }}>
      <Button title="Add dish" onPress={() => setForm(empty)} />
    </View>
    </View>
  );
}