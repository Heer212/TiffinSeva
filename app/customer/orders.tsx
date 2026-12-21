import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, FlatList, Text, View } from 'react-native';
import { Button, color, s } from '../../components/ui';
import { useAuth } from '../../lib/auth';
import { supabase } from '../../lib/supabase';

type Order = {
  id: string; status: string; total: number; address: string; created_at: string;
  providers: { business_name: string } | null;
  order_items: { id: string; item_name: string; qty: number; price: number }[];
};

export default function Orders() {
  const { profile } = useAuth();
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    if (!profile) return;
    setLoading(true);
    setError('');
    const { data, error } = await supabase.from('orders')
      .select('id,status,total,address,created_at,providers(business_name),order_items(id,item_name,qty,price)')
      .eq('customer_id', profile.id).order('created_at', { ascending: false });
    if (error) setError(error.message);
    else setOrders(data as unknown as Order[]);
    setLoading(false);
  }, [profile?.id]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  if (error) {
    return (
      <View style={s.screen}>
        <Text style={s.note}>Could not load your orders. {error}</Text>
        <Button title="Try again" onPress={load} />
      </View>
    );
  }

  return (
    <FlatList
      style={{ backgroundColor: color.bg }}
      contentContainerStyle={{ padding: 16, gap: 12 }}
      data={orders}
      keyExtractor={(o) => o.id}
      refreshing={loading}
      onRefresh={load}
      ListEmptyComponent={loading ? <ActivityIndicator size="large" /> : <Text style={s.note}>No orders yet. Choose a tiffin to order.</Text>}
      renderItem={({ item }) => (
        <View style={{ backgroundColor: '#fff', borderRadius: 10, padding: 14, gap: 4 }}>
          <Text style={{ fontSize: 18, fontWeight: '600', color: color.text }}>{item.providers?.business_name ?? 'Tiffin order'}</Text>
          <Text style={{ color: color.brand, fontWeight: '700' }}>{item.status.replace(/_/g, ' ')}</Text>
          {item.order_items.map((i) => <Text key={i.id} style={s.note}>{i.qty} × {i.item_name}  ₹{i.price}</Text>)}
          <Text style={{ color: color.text, fontWeight: '600' }}>Total ₹{item.total}</Text>
          <Text style={s.note}>{new Date(item.created_at).toLocaleString('en-IN')}</Text>
          <Text style={s.note}>{item.address}</Text>
        </View>
      )}
    />
  );
}
