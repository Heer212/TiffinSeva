import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { supabase } from '../lib/supabase';
import { DishImage } from './DishImage';
import { Button, color, s } from './ui';

type Option = { id: string; day_of_week: number; position: number; name: string; image_url: string | null };
type Day = { id: string; delivery_date: string; status: string; option_id: string | null; order_id: string | null; orders: { status: string } | null };
type Sub = {
  id: string; plan_name: string; provider_id: string;
  plans: { meal_type: string; order_cutoff: string; plan_options: Option[] };
  providers: { business_name: string } | null;
  subscription_days: Day[];
};

const meals = ['breakfast', 'lunch', 'dinner'];
const card = { backgroundColor: '#fff', borderRadius: 10, padding: 12, gap: 8 };
const bold = { fontSize: 16, fontWeight: '600' as const, color: color.text };
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const nice = (date: string) => date === iso(new Date()) ? 'Today'
  : new Date(`${date}T00:00`).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });

// Changes are allowed until the cutoff, or, once the order exists, until cooking starts
const beforeCutoff = (sub: Sub, d: Day) => new Date() < new Date(`${d.delivery_date}T${sub.plans.order_cutoff}`);
const canPick = (sub: Sub, d: Day) => d.status === 'scheduled' && !d.order_id && beforeCutoff(sub, d);
const canSkip = (sub: Sub, d: Day) => d.status === 'scheduled' &&
  (d.order_id ? ['placed', 'accepted'].includes(d.orders?.status ?? '') : beforeCutoff(sub, d));

export function MyPlans({ version }: { version: string }) {
  const insets = useSafeAreaInsets();
  const [subs, setSubs] = useState<Sub[]>([]);
  const [openKey, setOpenKey] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const { data, error } = await supabase.from('subscriptions')
      .select('id,plan_name,provider_id,plans(meal_type,order_cutoff,plan_options(id,day_of_week,position,name,image_url)),providers(business_name),subscription_days(id,delivery_date,status,option_id,order_id,orders(status))')
      .eq('status', 'active');
    setError(error?.message ?? '');
    if (data) setSubs(data as unknown as Sub[]);
  }, []);

  // version changes when an order's status changes
  useFocusEffect(useCallback(() => { load(); }, [load, version]));

  async function change(fn: string, args: object) {
    setBusy(true);
    const { error } = await supabase.rpc(fn, args);
    if (error) Alert.alert('Could not change', error.message);
    await load();
    setBusy(false);
  }

  const askSkip = (d: Day) => Alert.alert(`Skip ${nice(d.delivery_date)}?`,
    'One delivery day is added at the end of your plan. This cannot be undone.',
    [{ text: 'Keep' }, { text: 'Skip', style: 'destructive', onPress: () => change('skip_day', { p_day: d.id }) }]);

  // Breakfast, lunch and dinner of one tiffin plan are shown together
  const groups: Record<string, Sub[]> = {};
  subs.forEach((sub) => { (groups[`${sub.provider_id}|${sub.plan_name}`] ??= []).push(sub); });
  Object.values(groups).forEach((g) => g.sort((a, b) => meals.indexOf(a.plans.meal_type) - meals.indexOf(b.plans.meal_type)));

  function meal(sub: Sub, d: Day, editable: boolean) {
    const weekday = new Date(`${d.delivery_date}T00:00`).getDay() || 7;
    const options = sub.plans.plan_options.filter((o) => o.day_of_week === weekday).sort((a, b) => a.position - b.position);
    const chosen = options.find((o) => o.id === d.option_id) ?? options[0];
    const pick = editable && canPick(sub, d) && options.length > 1;
    return (
      <View key={d.id} style={{ gap: 6 }}>
        <Text style={{ color: color.brand, fontWeight: '700' }}>
          {sub.plans.meal_type}{d.status === 'skipped' ? ', skipped' : d.orders ? `, ${d.orders.status.replace(/_/g, ' ')}` : ''}
        </Text>
        {(pick ? options : chosen ? [chosen] : []).map((o) => (
          <Pressable key={o.id} disabled={!pick || busy} onPress={() => change('set_day_option', { p_day: d.id, p_option: o.id })}
            accessibilityState={{ selected: o.id === chosen?.id }}
            style={[{ flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 10, padding: 6, borderWidth: 2, borderColor: 'transparent' }, pick && o.id === chosen?.id && { borderColor: color.brand }]}>
            <DishImage url={o.image_url} size={48} />
            <Text style={{ flex: 1, color: color.text }}>{pick && o.id === chosen?.id ? '✓ ' : ''}{o.name}</Text>
          </Pressable>
        ))}
        {editable && canSkip(sub, d) && (
          <Text style={[s.link, { textAlign: 'left', paddingVertical: 6 }]} onPress={() => !busy && askSkip(d)}>
            {d.order_id ? `Cancel ${sub.plans.meal_type}` : `Skip ${sub.plans.meal_type}`}
          </Text>
        )}
      </View>
    );
  }

  const today = iso(new Date());
  const datesOf = (group: Sub[]) => [...new Set(group.flatMap((g) => g.subscription_days.map((d) => d.delivery_date)))]
    .filter((date) => date >= today).sort();
  const dayCard = (group: Sub[], date: string, editable: boolean) => group.map((sub) => {
    const d = sub.subscription_days.find((x) => x.delivery_date === date);
    return d ? meal(sub, d, editable) : null;
  });
  const open = groups[openKey];

  if (error) return <Text style={[s.link, { padding: 16 }]} onPress={load}>Could not load your plans. {error} Tap to retry.</Text>;
  if (!subs.length) return null;

  return (
    <>
      <ScrollView style={{ flexGrow: 0, maxHeight: 340 }} contentContainerStyle={{ padding: 16, paddingBottom: 0, gap: 8 }}>
        {Object.entries(groups).map(([key, group]) => {
          const date = datesOf(group)[0];
          return (
            <Pressable key={key} style={card} onPress={() => setOpenKey(key)} accessibilityRole="button">
              <Text style={bold}>{group[0].plan_name}, {group[0].providers?.business_name}</Text>
              <Text style={s.note}>{date ? `${nice(date)}'s menu` : 'No deliveries left'}</Text>
              {!!date && dayCard(group, date, false)}
              <Text style={s.link}>All days, change or skip</Text>
            </Pressable>
          );
        })}
      </ScrollView>

      <Modal visible={!!open} animationType="slide" onRequestClose={() => setOpenKey('')}>
        {open && (
          <ScrollView style={{ backgroundColor: color.bg }}
            contentContainerStyle={{ padding: 16, paddingTop: insets.top + 8, paddingBottom: insets.bottom + 24, gap: 12 }}>
            <Text style={[s.link, { textAlign: 'left' }]} onPress={() => setOpenKey('')}>Back</Text>
            <Text style={s.title}>{open[0].plan_name}</Text>
            {datesOf(open).map((date) => (
              <View key={date} style={card}>
                <Text style={bold}>{nice(date)}</Text>
                {dayCard(open, date, true)}
              </View>
            ))}
          </ScrollView>
        )}
      </Modal>
    </>
  );
}
