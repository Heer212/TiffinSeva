import { useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, BackHandler, FlatList, Pressable, SectionList, Text, View } from 'react-native';
import { formatTime } from '../../components/TimeField';
import { Button, color, Field, s } from '../../components/ui';
import { supabase } from '../../lib/supabase';

type Provider = { id: string; business_name: string; area: string };
type Item = { id: string; name: string; description: string | null; meal_type: string; price: number; order_cutoff: string; delivery_time: string };

const card = { backgroundColor: '#fff', borderRadius: 10, padding: 14, gap: 4 };
const list = { padding: 16, gap: 12 };

function useLoad<T>(query: () => PromiseLike<{ data: unknown; error: { message: string } | null }>, key: string) {
  const [rows, setRows] = useState<T[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    const { data, error } = await query();
    if (error) setError(error.message);
    else setRows(data as T[]);
    setLoading(false);
  }, [key]);
  useEffect(() => { load(); }, [load]);
  return { rows, loading, error, load };
}

function Failed({ error, retry }: { error: string; retry: () => void }) {
  return (
    <View style={s.screen}>
      <Text style={s.note}>Could not load. {error}</Text>
      <Button title="Try again" onPress={retry} />
    </View>
  );
}

function ProviderMenu({ provider, back }: { provider: Provider; back: () => void }) {
  const { rows, loading, error, load } = useLoad<Item>(
    () => supabase.from('menu_items').select('*').eq('provider_id', provider.id).eq('available', true).order('delivery_time').order('name'),
    provider.id);

  const router = useRouter();
  const [cart, setCart] = useState<Record<string, number>>({});
  const [address, setAddress] = useState('');
  const [busy, setBusy] = useState(false);

  const change = (id: string, by: number) =>
    setCart((c) => ({ ...c, [id]: Math.min(20, Math.max(0, (c[id] ?? 0) + by)) }));
  const chosen = rows.filter((r) => cart[r.id] > 0);
  const total = chosen.reduce((sum, r) => sum + r.price * cart[r.id], 0);

  async function placeOrder() {
    if (!address.trim()) return Alert.alert('Enter your delivery address');
    setBusy(true);
    const { error } = await supabase.rpc('place_order', {
      p_provider: provider.id,
      p_items: chosen.map((r) => ({ menu_item_id: r.id, qty: cart[r.id] })),
      p_address: address.trim(),
    });
    setBusy(false);
    if (error) return Alert.alert('Could not place order', error.message);
    setCart({});
    Alert.alert('Order placed');
    router.navigate('/customer/orders');
  }

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => { back(); return true; });
    return () => sub.remove();
  }, [back]);

  if (error) return <Failed error={error} retry={load} />;

  const sections = ['breakfast', 'lunch', 'dinner']
    .map((meal) => ({ title: meal[0].toUpperCase() + meal.slice(1), data: rows.filter((r) => r.meal_type === meal) }))
    .filter((section) => section.data.length);

  return (
    <SectionList
      style={{ backgroundColor: color.bg }}
      contentContainerStyle={list}
      sections={sections}
      keyExtractor={(item) => item.id}
      refreshing={loading}
      onRefresh={load}
      keyboardShouldPersistTaps="handled"
      ListFooterComponent={chosen.length ? (
        <View style={{ gap: 12, marginTop: 8 }}>
          <Text style={s.title}>Total ₹{total.toFixed(2)}</Text>
          <Field placeholder="Delivery address" value={address} onChangeText={setAddress} multiline />
          <Button title="Place order" onPress={placeOrder} busy={busy} />
          <Text style={s.note}>Pay by cash or UPI on delivery.</Text>
        </View>
      ) : undefined}
      ListHeaderComponent={
        <View>
          <Text style={[s.link, { textAlign: 'left' }]} onPress={back}>Back to tiffins</Text>
          <Text style={s.title}>{provider.business_name}</Text>
          <Text style={s.note}>{provider.area}</Text>
        </View>
      }
      ListEmptyComponent={loading ? <ActivityIndicator size="large" /> : <Text style={s.note}>No dishes available right now.</Text>}
      renderSectionHeader={({ section }) => <Text style={{ fontSize: 20, fontWeight: '700', color: color.brand }}>{section.title}</Text>}
      renderItem={({ item }) => (
        <View style={card}>
          <Text style={{ fontSize: 18, fontWeight: '600', color: color.text }}>{item.name}  ₹{item.price}</Text>
          {!!item.description && <Text style={s.note}>{item.description}</Text>}
          <Text style={s.note}>Order before {formatTime(item.order_cutoff)}, delivery {formatTime(item.delivery_time)}</Text>
          <View style={{ flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center', gap: 8 }}>
            {cart[item.id] > 0 ? (
              <>
                <Text style={[s.link, { fontSize: 24 }]} onPress={() => change(item.id, -1)} accessibilityLabel="Remove one">−</Text>
                <Text style={{ fontSize: 18, color: color.text }}>{cart[item.id]}</Text>
                <Text style={[s.link, { fontSize: 24 }]} onPress={() => change(item.id, 1)} accessibilityLabel="Add one">+</Text>
              </>
            ) : <Text style={s.link} onPress={() => change(item.id, 1)}>Add to cart</Text>}
          </View>
        </View>
      )}
    />
  );
}

export default function Tiffins() {
  const [selected, setSelected] = useState<Provider | null>(null);
  const { rows, loading, error, load } = useLoad<Provider>(
    () => supabase.from('providers').select('id,business_name,area').eq('is_approved', true).eq('is_open', true).order('business_name'),
    'providers');
  const back = useCallback(() => setSelected(null), []);

  if (selected) return <ProviderMenu key={selected.id} provider={selected} back={back} />;
  if (error) return <Failed error={error} retry={load} />;

  return (
    <FlatList
      style={{ backgroundColor: color.bg }}
      contentContainerStyle={list}
      data={rows}
      keyExtractor={(p) => p.id}
      refreshing={loading}
      onRefresh={load}
      ListEmptyComponent={loading ? <ActivityIndicator size="large" /> : <Text style={s.note}>No tiffin services yet. Pull down to refresh.</Text>}
      renderItem={({ item }) => (
        <Pressable style={card} onPress={() => setSelected(item)} accessibilityRole="button">
          <Text style={{ fontSize: 18, fontWeight: '600', color: color.text }}>{item.business_name}</Text>
          <Text style={s.note}>{item.area}</Text>
        </Pressable>
      )}
    />
  );
}
