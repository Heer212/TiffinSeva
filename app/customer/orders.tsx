import { useState } from 'react';
import { OrderList } from '../../components/OrderList';
import { TrackModal } from '../../components/TrackModal';
import { Button } from '../../components/ui';
import { useOrders } from '../../lib/useOrders';

export default function Orders() {
  const data = useOrders();
  const [trackId, setTrackId] = useState('');
  // Map closes by itself once the order is delivered
  const tracking = data.orders.some((o) => o.id === trackId && o.status === 'out_for_delivery');

  return (
    <>
      <OrderList {...data} empty="No orders yet. Choose a tiffin to order."
        title={(o) => o.providers?.business_name ?? 'Tiffin order'}
        footer={(o) => o.status === 'out_for_delivery'
          ? <Button title="Track order" onPress={() => setTrackId(o.id)} /> : null} />
      {tracking && <TrackModal orderId={trackId} close={() => setTrackId('')} />}
    </>
  );
}
