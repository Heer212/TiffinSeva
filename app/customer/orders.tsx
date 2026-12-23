import { useState } from 'react';
import { OrderList } from '../../components/OrderList';
import { TrackModal } from '../../components/TrackModal';
import { Button } from '../../components/ui';
import { useOrders } from '../../lib/useOrders';

export default function Orders() {
  const data = useOrders();
  const [trackId, setTrackId] = useState('');
  return (
    <>
      <OrderList {...data} empty="No orders yet. Choose a tiffin to order."
        title={(o) => o.providers?.business_name ?? 'Tiffin order'}
        footer={(o) => ['placed', 'accepted', 'preparing', 'out_for_delivery'].includes(o.status)
          ? <Button title="Track order" onPress={() => setTrackId(o.id)} /> : null} />
      {!!trackId && <TrackModal orderId={trackId} close={() => setTrackId('')} />}
    </>
  );
}
