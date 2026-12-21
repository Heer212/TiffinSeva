import { OrderList } from '../../components/OrderList';
import { useOrders } from '../../lib/useOrders';

export default function Orders() {
  return <OrderList {...useOrders()} empty="No orders yet. Choose a tiffin to order."
    title={(o) => o.providers?.business_name ?? 'Tiffin order'} />;
}
