import { useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Linking, Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { FilterChips } from '../../components/FilterChips';
import { SearchBar } from '../../components/SearchBar';
import { TodayPlans } from '../../components/TodayPLans';
import { Button, color, s } from '../../components/ui';
import { matches } from '../../lib/search';
import { supabase } from '../../lib/supabase';
import { useOrders, type Order } from '../../lib/useOrders';
import { useShareLocation } from '../../lib/useShareLocation';

const next: Record<string, [string, string][]> = {
  placed: [['accepted', 'Accept order'], ['rejected', 'Reject order']],
  accepted: [['preparing', 'Start preparing']],
  preparing: [['out_for_delivery', 'Send for delivery']],
  out_for_delivery: [['delivered', 'Mark delivered']],
};

// label, background, text
const badge: Record<string, [string, string, string]> = {
  placed: ['New', '#FFF0C2', '#7A5200'],
  accepted: ['Accepted', '#DCEBFF', '#0B4A99'],
  preparing: ['Preparing', '#FFE2CC', '#8A3B00'],
  out_for_delivery: ['On the way', '#E9DDFF', '#4B238F'],
  delivered: ['Delivered', '#D8F3DC', '#155D27'],
  rejected: ['Rejected', '#FDE0E0', '#8F1D1D'],
  cancelled: ['Cancelled', '#E8E8E8', '#444444'],
};

const statuses = [{ label: 'All', value: '' }, ...Object.entries(badge).map(([value, b]) => ({ value, label: b[0] }))];
const card = { backgroundColor: '#fff', borderRadius: 10, padding: 12, gap: 4 };
const bold = { fontSize: 16, fontWeight: '600' as const, color: color.text };

function Badge({ status }: { status: string }) {
  const [label, backgroundColor, textColor] = badge[status] ?? [status, '#E8E8E8', '#444444'];
  return (
    <Text style={{ backgroundColor, color: textColor, fontWeight: '700', fontSize: 13, borderRadius: 12, overflow: 'hidden', paddingHorizontal: 10, paddingVertical: 4 }}>
      {label}
    </Text>
  );
}

const time = (o: Order) => new Date(o.created_at).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

export default function ProviderOrders() {
  const insets = useSafeAreaInsets();
  const data = useOrders();
  const [busyId, setBusyId] = useState('');
  const [openId, setOpenId] = useState('');
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('');

  // Uses all orders, so a filter never stops location sharing.
  const share = useShareLocation(data.orders.filter((o) => o.status === 'out_for_delivery').map((o) => o.id));

  const shown = data.orders.filter((o) =>
    (!status || o.status === status) && matches(query.trim(), o.customer_name, o.customer_phone));
  const open = data.orders.find((o) => o.id === openId);

  async function update(id: string, newStatus: string) {
    setBusyId(id);
    const { error } = await supabase.rpc('update_order_status', { p_order: id, p_status: newStatus });
    if (error) Alert.alert('Could not update order', error.message);
    await data.load();
    setBusyId('');
  }

  return (
    <View style={{ flex: 1, backgroundColor: color.bg }}>
      <View style={{ paddingHorizontal: 16, paddingTop: 12, gap: 8 }}>
        <SearchBar value={query} onChange={setQuery} placeholder="Search customer name or phone" />
        <FilterChips options={statuses} value={status} onChange={setStatus} />
        {share.sharing && <Text style={s.note}>Sharing your location with customers on the way.</Text>}
      </View>

      <FlatList
        contentContainerStyle={{ padding: 16, gap: 8 }}
        data={shown}
        keyExtractor={(o) => o.id}
        refreshing={data.loading}
        onRefresh={data.load}
        ListHeaderComponent={(
          <View style={{ gap: 8 }}>
            <TodayPlans onStarted={data.load} />
            {!!data.error && <Text style={s.link} onPress={data.load}>Could not load orders. {data.error} Tap to retry.</Text>}
          </View>
        )}
        ListEmptyComponent={data.loading ? <ActivityIndicator size="large" /> : data.error ? undefined : <Text style={s.note}>No orders found.</Text>}
        renderItem={({ item }) => (
          <Pressable style={[card, { flexDirection: 'row', alignItems: 'center', gap: 12 }]} onPress={() => setOpenId(item.id)} accessibilityRole="button">
            <View style={{ flex: 1 }}>
              <Text style={bold} numberOfLines={1}>{item.customer_name || 'Customer'}</Text>
              <Text style={s.note} numberOfLines={1}>{time(item)}{Number(item.total) > 0 ? `, ₹${item.total}` : ', plan'}</Text>
            </View>
            <Badge status={item.status} />
          </Pressable>
        )}
      />

      <Modal visible={!!open} animationType="slide" onRequestClose={() => setOpenId('')}>
        {open && (
          <ScrollView style={{ backgroundColor: color.bg }}
            contentContainerStyle={{ padding: 16, paddingTop: insets.top + 8, paddingBottom: insets.bottom + 24, gap: 12 }}>
            <Text style={[s.link, { textAlign: 'left' }]} onPress={() => setOpenId('')}>Back</Text>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
              <Text style={[s.title, { flexShrink: 1 }]}>{open.customer_name || 'Customer'}</Text>
              <Badge status={open.status} />
            </View>
            <View style={card}>
              {open.order_items.map((i) => <Text key={i.id} style={bold}>{i.qty} × {i.item_name}</Text>)}
              <Text style={s.note}>{Number(open.total) > 0 ? `Total ₹${open.total}` : 'Plan delivery'}</Text>
              <Text style={s.note}>{time(open)}</Text>
            </View>
            <View style={card}>
              <Text style={s.note}>{open.address}</Text>
              <Text style={s.link} onPress={() => Linking.openURL(`tel:${open.customer_phone}`)}>Call {open.customer_phone}</Text>
            </View>
            {open.status === 'out_for_delivery' && (
              <>
                <Button title={share.sharing ? 'Stop sharing location' : 'Share my location'} onPress={() => share.setSharing(!share.sharing)} />
                {!!share.error && <Text style={s.note}>Location not sent. {share.error}</Text>}
              </>
            )}
            {next[open.status]?.map(([value, label]) => (
              <Button key={value} title={label} busy={busyId === open.id} onPress={() => update(open.id, value)} />
            ))}
          </ScrollView>
        )}
      </Modal>
    </View>
  );
}
