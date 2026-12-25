import { useState } from 'react';
import { Alert, View } from 'react-native';
import { MyPlans } from '../../components/MyPlans';
import { OrderList } from '../../components/OrderList';
import { TrackModal } from '../../components/TrackModal';
import { Button } from '../../components/ui';
import { supabase } from '../../lib/supabase';
import { useOrders } from '../../lib/useOrders';

export default function Orders() {
  const data = useOrders();
  const [trackId, setTrackId] = useState('');

  const cancel = (id: string) => Alert.alert('Cancel this order?', '', [
    { text: 'Keep' },
    {
      text: 'Cancel order', style: 'destructive', onPress: async () => {
        const { error } = await supabase.rpc('update_order_status', { p_order: id, p_status: 'cancelled' });
        if (error) Alert.alert('Could not cancel', error.message);
        data.load();
      },
    },
  ]);

  return (
    <>
      <OrderList {...data} header={<MyPlans version={data.orders.map((o) => o.status).join()} />}
        empty="No orders yet. Choose a tiffin to order."
        title={(o) => o.providers?.business_name ?? 'Tiffin order'}
        footer={(o) => ['placed', 'accepted', 'preparing', 'out_for_delivery'].includes(o.status) ? (
          <View style={{ gap: 8 }}>
            <Button title="Track order" onPress={() => setTrackId(o.id)} />
            {['placed', 'accepted'].includes(o.status) && <Button title="Cancel order" onPress={() => cancel(o.id)} />}
          </View>
        ) : null} />
      {!!trackId && <TrackModal orderId={trackId} close={() => setTrackId('')} />}
    </>
  );
}
