import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, BackHandler, FlatList, Pressable, SectionList, Text, View } from 'react-native';
import { formatTime } from '../../components/TimeField';
import { Button, color, s } from '../../components/ui';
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
