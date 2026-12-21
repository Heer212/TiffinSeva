import type { ReactNode } from 'react';
import { ActivityIndicator, FlatList, Text, View } from 'react-native';
import type { Order, useOrders } from '../lib/useOrders';
import { Button, color, s } from './ui';

type Props = ReturnType<typeof useOrders> & {
  empty: string; title: (o: Order) => string; footer?: (o: Order) => ReactNode; header?: ReactNode;
};

export function OrderList({ orders, loading, error, load, empty, title, footer, header }: Props) {
  return (
    <View style={{ flex: 1, backgroundColor: color.bg }}>
      {header}
      <FlatList
        style={{ flex: 1 }}
        contentContainerStyle={{ padding: 16, gap: 12 }}
        data={orders}
        keyExtractor={(o) => o.id}
        refreshing={loading}
        onRefresh={load}
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={error ? (
          <View style={{ gap: 8 }}>
            <Text style={s.note}>Could not load orders. {error}</Text>
            <Button title="Try again" onPress={load} />
          </View>
        ) : undefined}
        ListEmptyComponent={loading ? <ActivityIndicator size="large" /> : error ? undefined : <Text style={s.note}>{empty}</Text>}
        renderItem={({ item }) => (
          <View style={{ backgroundColor: '#fff', borderRadius: 10, padding: 14, gap: 4 }}>
            <Text style={{ fontSize: 18, fontWeight: '600', color: color.text }}>{title(item)}</Text>
            <Text style={{ color: color.brand, fontWeight: '700' }}>{item.status.replace(/_/g, ' ')}</Text>
            {item.order_items.map((i) => <Text key={i.id} style={s.note}>{i.qty} × {i.item_name}  ₹{i.price}</Text>)}
            <Text style={{ color: color.text, fontWeight: '600' }}>Total ₹{item.total}</Text>
            <Text style={s.note}>{new Date(item.created_at).toLocaleString('en-IN')}</Text>
            <Text style={s.note}>{item.address}</Text>
            {footer?.(item)}
          </View>
        )}
      />
    </View>
  );
}
