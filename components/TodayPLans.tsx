import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, Linking, Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { supabase } from '../lib/supabase';
import { Button, color, s } from './ui';

type Day = {
  id: string; delivery_date: string; order_id: string | null;
  orders: { status: string } | null;
  plan_options: { name: string } | null;
  subscriptions: {
    customer_id: string; customer_name: string; customer_phone: string; address: string;
    plan_name: string; plans: { meal_type: string; plan_type: string };
    id: string; total: number; payment_status: string;
  };
};
type Later = { id: string; customer_name: string; plan_name: string; start_date: string; total: number; payment_status: string };

const meals = ['breakfast', 'lunch', 'dinner'];
const card = { backgroundColor: '#fff', borderRadius: 10, padding: 12, gap: 6 };
const next: Record<string, [string, string]> = {
  accepted: ['preparing', 'Start preparing'],
  preparing: ['out_for_delivery', 'Send for delivery'],
  out_for_delivery: ['delivered', 'Mark delivered'],
};
const tabs = ['Today', 'Tomorrow', 'Later'];
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

// One entry per customer and address, with meals in the order of the day
function byCustomer(days: Day[]) {
  const all: Record<string, Day[]> = {};
  days.forEach((d) => { (all[`${d.subscriptions.customer_id}|${d.subscriptions.address}`] ??= []).push(d); });
  return Object.entries(all).map(([key, list]) => ({
    key,
    who: list[0].subscriptions,
    list: list.sort((a, b) => meals.indexOf(a.subscriptions.plans.meal_type) - meals.indexOf(b.subscriptions.plans.meal_type)),
  }));
}

export function TodayPlans({ onStarted }: { onStarted: () => void }) {
  const [days, setDays] = useState<Day[]>([]);
  const [later, setLater] = useState<Later[]>([]);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState('');
  const [openKey, setOpenKey] = useState('');
  const [tab, setTab] = useState('Today');
  const insets = useSafeAreaInsets();
  const today = iso(new Date());
  const tomorrow = iso(new Date(Date.now() + 86400000));

  const load = useCallback(async () => {
    const [d, l] = await Promise.all([
      supabase.from('subscription_days')
        .select('id,delivery_date,order_id,orders(status),plan_options(name),subscriptions!inner(customer_id,customer_name,customer_phone,address,plan_name,status,id,total,payment_status,plans(meal_type,plan_type))')
        .in('delivery_date', [today, tomorrow]).eq('status', 'scheduled').eq('subscriptions.status', 'active'),
      supabase.from('subscriptions').select('id,customer_name,plan_name,start_date,total,payment_status')
        .eq('status', 'active').gt('start_date', tomorrow).order('start_date'),
    ]);
    setError(d.error?.message ?? l.error?.message ?? '');
    if (d.data) setDays(d.data as unknown as Day[]);
    if (l.data) setLater(l.data);
  }, [today, tomorrow]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  async function start(id: string) {
    setBusyId(id);
    const { error } = await supabase.rpc('start_plan_day', { p_day: id });
    if (error) Alert.alert('Could not start delivery', error.message);
    else onStarted();
    await load();
    setBusyId('');
  }

  function askPaid(id: string, name: string, total: number) {
    Alert.alert(`Received ₹${total} from ${name}?`, 'This cannot be undone.', [
      { text: 'No' },
      {
        text: 'Yes, mark paid', onPress: async () => {
          const { error } = await supabase.rpc('mark_subscription_paid', { p_sub: id });
          if (error) Alert.alert('Could not update payment', error.message);
          await load();
        },
      },
    ]);
  }

  const payment = (id: string, name: string, total: number, status: string) => status === 'paid'
    ? <Text style={{ color: '#155D27', fontWeight: '700' }}>₹{total} paid</Text>
    : (
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
        <Text style={{ color: '#A33', fontWeight: '700' }}>₹{total} payment pending</Text>
        <Text style={[s.link, { paddingVertical: 8 }]} onPress={() => askPaid(id, name, total)}>Mark paid</Text>
      </View>
    );

  const info = (d: Day) => {
    const sub = d.subscriptions;
    return (
      <>
        <Text style={{ fontWeight: '700', color: color.brand }}>{sub.plans.meal_type}</Text>
        <Text style={s.note}>Plan: {sub.plan_name} ({sub.plans.plan_type})</Text>
        <Text style={{ fontSize: 16, color: color.text }}>{d.plan_options?.name ?? 'Menu not set'}</Text>
        {payment(sub.id, sub.customer_name, sub.total, sub.payment_status)}
      </>
    );
  };

  async function move(orderId: string, status: string) {
    setBusyId(orderId);
    const { error } = await supabase.rpc('update_order_status', { p_order: orderId, p_status: status });
    if (error) Alert.alert('Could not update order', error.message);
    else onStarted();
    await load();
    setBusyId('');
  }

  if (error) return <Text style={s.link} onPress={load}>Could not load plan orders. {error} Tap to retry.</Text>;
  if (!days.length && !later.length) return null;

  const date = tab === 'Today' ? today : tomorrow;
  const shown = days.filter((d) => d.delivery_date === date);
  const people = tab === 'Later' ? [] : byCustomer(shown);
  const open = people.find((p) => p.key === openKey);

  // How many of each dish to cook
  const cook = meals.map((meal) => {
    const count: Record<string, number> = {};
    shown.filter((d) => d.subscriptions.plans.meal_type === meal)
      .forEach((d) => { const dish = d.plan_options?.name ?? 'Menu not set'; count[dish] = (count[dish] ?? 0) + 1; });
    return { meal, dishes: Object.entries(count) };
  }).filter((c) => c.dishes.length);

  return (
    <View style={{ gap: 8 }}>
      <Text style={{ fontSize: 17, fontWeight: '700', color: color.brand }}>Plan orders</Text>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {tabs.map((t) => (
          <Pressable key={t} onPress={() => setTab(t)} accessibilityState={{ selected: tab === t }}
            style={[s.input, { flex: 1, alignItems: 'center' }, tab === t && { borderColor: color.brand, borderWidth: 2 }]}>
            <Text style={{ color: color.text }}>{t}</Text>
          </Pressable>
        ))}
      </View>

      {tab !== 'Later' && !!cook.length && (
        <View style={card}>
          <Text style={{ fontWeight: '700', color: color.text }}>To cook</Text>
          {cook.map((c) => (
            <Text key={c.meal} style={{ color: color.text }}>
              {c.meal}: {c.dishes.map(([dish, n]) => `${dish} × ${n}`).join('; ')}
            </Text>
          ))}
        </View>
      )}

      {people.map(({ key, who, list }) => (
        <Pressable key={key} style={[card, { flexDirection: 'row', alignItems: 'center' }]} onPress={() => setOpenKey(key)} accessibilityRole="button">
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 16, fontWeight: '700', color: color.text }}>{who.customer_name}</Text>
            <Text style={s.note}>{list.map((d) => d.subscriptions.plans.meal_type).join(', ')}</Text>
          </View>
          {list.some((d) => d.subscriptions.payment_status !== 'paid') && <Text style={{ color: '#A33', fontWeight: '700' }}>Payment due</Text>}
        </Pressable>
      ))}
      {tab !== 'Later' && !people.length && <Text style={s.note}>No plan orders for {tab.toLowerCase()}.</Text>}

      {tab === 'Later' && (later.length ? later.map((u) => (
        <View key={u.id} style={card}>
          <Text style={s.note}>Starts {u.start_date}: {u.customer_name}, {u.plan_name}</Text>
          {payment(u.id, u.customer_name, u.total, u.payment_status)}
        </View>
      )) : <Text style={s.note}>No plans starting later.</Text>)}

      <Modal visible={!!open} animationType="slide" onRequestClose={() => setOpenKey('')}>
        {open && (
          <ScrollView style={{ backgroundColor: color.bg }}
            contentContainerStyle={{ padding: 16, paddingTop: insets.top + 8, paddingBottom: insets.bottom + 24, gap: 12 }}>
            <Text style={[s.link, { textAlign: 'left' }]} onPress={() => setOpenKey('')}>Back</Text>
            <Text style={s.title}>{open.who.customer_name}</Text>
            <Text style={s.note}>{tab}'s order</Text>
            <View style={card}>
              <Text style={s.note}>{open.who.address}</Text>
              <Text style={s.link} onPress={() => Linking.openURL(`tel:${open.who.customer_phone}`)}>Call {open.who.customer_phone}</Text>
            </View>
            {open.list.map((d) => {
              const status = d.orders?.status ?? '';
              return (
                <View key={d.id} style={card}>
                  {info(d)}
                  {!!d.order_id && <Text style={s.note}>Order: {status.replace(/_/g, ' ')}</Text>}
                  {tab === 'Today' && !d.order_id && (
                    <Button title={`Start ${d.subscriptions.plans.meal_type}`} busy={busyId === d.id} onPress={() => start(d.id)} />
                  )}
                  {!!d.order_id && !!next[status] && (
                    <Button title={next[status][1]} busy={busyId === d.order_id} onPress={() => move(d.order_id!, next[status][0])} />
                  )}
                </View>
              );
            })}
          </ScrollView>
        )}
      </Modal>
    </View>
  );
}
