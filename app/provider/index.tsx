import { useState } from 'react';
import { Alert, Linking, Text, View } from 'react-native';
import { FilterChips } from '../../components/FilterChips';
import { OrderList } from '../../components/OrderList';
import { SearchBar } from '../../components/SearchBar';
import { Button, s } from '../../components/ui';
import { matches } from '../../lib/search';
import { useShareLocation } from '../../lib/useShareLocation';
import { supabase } from '../../lib/supabase';
import { useOrders, type Order } from '../../lib/useOrders';

const next: Record<string, [string, string][]> = {
  placed: [['accepted', 'Accept order'], ['rejected', 'Reject order']],
  accepted: [['preparing', 'Start preparing']],
  preparing: [['out_for_delivery', 'Send for delivery']],
  out_for_delivery: [['delivered', 'Mark delivered']],
};

const statuses = [{ label: 'All', value: '' }, ...['placed', 'accepted', 'preparing', 'out_for_delivery', 'delivered', 'rejected', 'cancelled']
  .map((value) => ({ value, label: value.replace(/_/g, ' ') }))];

export default function ProviderOrders() {
  const data = useOrders();
  const [busyId, setBusyId] = useState('');
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('');

  // Uses all orders, so a filter never stops location sharing.
  const share = useShareLocation(data.orders.filter((o) => o.status === 'out_for_delivery').map((o) => o.id));

  const filtering = !!(query.trim() || status);
  const shown = data.orders.filter((o) =>
    (!status || o.status === status) && matches(query.trim(), o.customer_name, o.customer_phone));

  async function update(id: string, newStatus: string) {
    setBusyId(id);
    const { error } = await supabase.rpc('update_order_status', { p_order: id, p_status: newStatus });
    if (error) Alert.alert('Could not update order', error.message);
    await data.load();
    setBusyId('');
  }

  const actions = (o: Order) => (
    <View style={{ gap: 8, marginTop: 8 }}>
      <Text style={s.link} onPress={() => Linking.openURL(`tel:${o.customer_phone}`)}>Call {o.customer_phone}</Text>
      {o.status === 'out_for_delivery' && (
        <>
          <Button title={share.sharing ? 'Stop sharing location' : 'Share my location'} onPress={() => share.setSharing(!share.sharing)} />
          {!!share.error && <Text style={s.note}>Location not sent. {share.error}</Text>}
        </>
      )}
      {next[o.status]?.map(([value, label]) => (
        <Button key={value} title={label} busy={busyId === o.id} onPress={() => update(o.id, value)} />
      ))}
    </View>
  );

  const header = (
    <View style={{ paddingHorizontal: 16, paddingTop: 12, gap: 8 }}>
      <SearchBar value={query} onChange={setQuery} placeholder="Search customer name or phone" />
      <FilterChips options={statuses} value={status} onChange={setStatus} />
      {filtering && <Text style={s.link} onPress={() => { setQuery(''); setStatus(''); }}>Clear filters</Text>}
    </View>
  );

  return <OrderList {...data} orders={shown} header={header} empty={filtering ? 'No results.' : 'No orders yet.'}
    title={(o) => o.customer_name || 'Customer'} footer={actions} />;
}
