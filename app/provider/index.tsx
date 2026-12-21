import { useState } from 'react';
import { Alert, Linking, Text, View } from 'react-native';
import { OrderList } from '../../components/OrderList';
import { Button, s } from '../../components/ui';
import { useShareLocation } from '../../lib/useShareLocation';
import { supabase } from '../../lib/supabase';
import { useOrders, type Order } from '../../lib/useOrders';

const next: Record<string, [string, string][]> = {
  placed: [['accepted', 'Accept order'], ['rejected', 'Reject order']],
  accepted: [['preparing', 'Start preparing']],
  preparing: [['out_for_delivery', 'Send for delivery']],
  out_for_delivery: [['delivered', 'Mark delivered']],
};

export default function ProviderOrders() {
  const data = useOrders();
  const [busyId, setBusyId] = useState('');

  const share = useShareLocation(data.orders.filter((o) => o.status === 'out_for_delivery').map((o) => o.id));

  async function update(id: string, status: string) {
    setBusyId(id);
    const { error } = await supabase.rpc('update_order_status', { p_order: id, p_status: status });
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
      {next[o.status]?.map(([status, label]) => (
        <Button key={status} title={label} busy={busyId === o.id} onPress={() => update(o.id, status)} />
      ))}
    </View>
  );

  return <OrderList {...data} empty="No orders yet." title={(o) => o.customer_name || 'Customer'} footer={actions} />;
}
