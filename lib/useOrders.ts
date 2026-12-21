import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { supabase } from './supabase';

export type Order = {
  id: string; status: string; total: number; address: string; created_at: string;
  customer_name: string; customer_phone: string;
  providers: { business_name: string } | null;
  order_items: { id: string; item_name: string; qty: number; price: number }[];
};

// Row Level Security returns only this user's orders (customer or provider).
export function useOrders() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    const { data, error } = await supabase.from('orders')
      .select('*,providers(business_name),order_items(id,item_name,qty,price)')
      .order('created_at', { ascending: false });
    setError(error ? error.message : '');
    if (!error) setOrders(data as unknown as Order[]);
    setLoading(false);
  }, []);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  useEffect(() => {
    const channel = supabase.channel(`orders-${Math.random()}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, () => { load(); })
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [load]);

  return { orders, loading, error, load };
}
