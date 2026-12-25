import { useEffect, useState } from 'react';
import { Alert, Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { supabase } from '../lib/supabase';
import { DishImage } from './DishImage';
import { formatTime } from './TimeField';
import { Button, color, Field, s } from './ui';

const days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const card = { backgroundColor: '#fff', borderRadius: 10, padding: 14, gap: 4 };
const bold = { fontSize: 18, fontWeight: '600' as const, color: color.text };

type Option = { id: string; day_of_week: number; position: number; name: string; image_url: string | null };
type Plan = {
  id: string; name: string; description: string | null; plan_type: string; meal_type: string;
  price: number; order_cutoff: string; delivery_time: string; plan_options: Option[];
};

// The next 7 dates, starting today, as YYYY-MM-DD in phone time
function nextDates() {
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() + i);
    const value = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    return { value, label: d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' }) };
  });
}

export function ProviderPlans({ providerId }: { providerId: string }) {
  const insets = useSafeAreaInsets();
  const [plans, setPlans] = useState<Plan[]>([]);
  const [error, setError] = useState('');
  const [group, setGroup] = useState<Plan[] | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  // chosen option for a meal on a weekday, keyed by plan and weekday
  const [choice, setChoice] = useState<Record<string, string>>({});
  const [start, setStart] = useState('');
  const [address, setAddress] = useState('');
  const [busy, setBusy] = useState(false);
  const dates = nextDates();

  useEffect(() => {
    supabase.from('plans')
      .select('id,name,description,plan_type,meal_type,price,order_cutoff,delivery_time,plan_options(id,day_of_week,position,name,image_url)')
      .eq('provider_id', providerId).eq('active', true).order('price')
      .then(({ data, error }) => {
        if (error) setError(error.message);
        else setPlans(data as Plan[]);
      });
  }, [providerId]);

  // One plan per meal in the database, shown here as one plan
  const order = ['breakfast', 'lunch', 'dinner'];
  const groups = Object.values(plans.reduce<Record<string, Plan[]>>((all, p) => {
    (all[`${p.plan_type}|${p.name}`] ??= []).push(p);
    return all;
  }, {})).map((g) => g.sort((a, b) => order.indexOf(a.meal_type) - order.indexOf(b.meal_type)));

  const chosen = group?.filter((p) => picked.includes(p.id)) ?? [];
  const total = chosen.reduce((sum, p) => sum + Number(p.price), 0);

  async function subscribe() {
    if (!chosen.length) return Alert.alert('Select at least one meal');
    if (!address.trim()) return Alert.alert('Enter your delivery address');
    setBusy(true);
    const started: string[] = [];
    for (const p of chosen) {
      const { data: subId, error } = await supabase.rpc('subscribe', { p_plan: p.id, p_start: start, p_address: address.trim() });
      if (error) {
        setBusy(false);
        setPicked((ids) => ids.filter((id) => !chosen.some((c) => c.id === id && started.includes(c.meal_type))));
        return Alert.alert(`Could not start ${p.meal_type}`, `${error.message}${started.length ? `\nAlready started: ${started.join(', ')}` : ''}`);
      }
      started.push(p.meal_type);

      // Save the chosen options on every delivery day
      const list = await supabase.from('subscription_days').select('id,delivery_date,option_id').eq('subscription_id', subId);
      let failed = !!list.error;
      for (const d of list.data ?? []) {
        const wanted = choice[`${p.id}|${new Date(`${d.delivery_date}T00:00`).getDay() || 7}`];
        if (!wanted || wanted === d.option_id) continue;
        const saved = await supabase.rpc('set_day_option', { p_day: d.id, p_option: wanted });
        if (saved.error) failed = true;
      }
      if (failed) Alert.alert(`Some ${p.meal_type} choices were not saved`, 'Check them in My orders, under My plans.');
    }
    setBusy(false);
    setGroup(null);
    Alert.alert('Delivery plan started', 'Pay by cash or UPI to the tiffin service.');
  }

  if (error) return <Text style={s.note}>Could not load plans. {error}</Text>;
  if (!plans.length) return null;

  return (
    <View style={{ gap: 8 }}>
      <Text style={{ fontSize: 20, fontWeight: '700', color: color.brand }}>Weekly and monthly plans</Text>
      {groups.map((g) => (
        <Pressable key={g[0].id} style={card} accessibilityRole="button"
          onPress={() => { setGroup(g); setPicked([]); setChoice({}); setStart(dates[1].value); }}>
          <Text style={bold}>{g[0].name}</Text>
          <Text style={s.note}>{g[0].plan_type}: {g.map((p) => `${p.meal_type} ₹${p.price}`).join(', ')}</Text>
          <Text style={s.note}>Tap to see the menu.</Text>
        </Pressable>
      ))}

      <Modal visible={!!group} animationType="slide" onRequestClose={() => setGroup(null)}>
        {group && (
          <ScrollView style={{ backgroundColor: color.bg }} keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ padding: 16, paddingTop: insets.top + 8, paddingBottom: insets.bottom + 24, gap: 12 }}>
            <Text style={[s.link, { textAlign: 'left' }]} onPress={() => setGroup(null)}>Back</Text>
            <Text style={s.title}>{group[0].name}</Text>
            {!!group[0].description && <Text style={s.note}>{group[0].description}</Text>}
            <Text style={s.note}>{group[0].plan_type === 'weekly' ? '7' : '30'} deliveries of each meal. Select your meals.</Text>

            <View style={{ flexDirection: 'row', gap: 8 }}>
              {group.map((plan) => {
                const on = picked.includes(plan.id);
                return (
                  <Pressable key={plan.id} style={[card, { flex: 1, alignItems: 'center', borderWidth: 2, borderColor: on ? color.brand : '#fff' }]}
                    accessibilityRole="checkbox" accessibilityState={{ checked: on }}
                    onPress={() => setPicked(on ? picked.filter((id) => id !== plan.id) : [...picked, plan.id])}>
                    <Text style={{ fontWeight: '600', color: color.text }}>{on ? '✓ ' : ''}{plan.meal_type}</Text>
                    <Text style={s.note}>₹{plan.price}</Text>
                    <Text style={s.note}>{formatTime(plan.delivery_time)}</Text>
                  </Pressable>
                );
              })}
            </View>

            {days.map((day, i) => {
              const served = group
                .map((plan) => ({
                  plan,
                  options: plan.plan_options.filter((o) => o.day_of_week === i + 1).sort((a, b) => a.position - b.position),
                }))
                .filter((m) => m.options.length);
              if (!served.length) return null;
              return (
                <View key={day} style={[card, { gap: 8 }]}>
                  <Text style={bold}>{day}</Text>
                  {served.map(({ plan, options }) => (
                    <View key={plan.id} style={{ gap: 6 }}>
                      <Text style={{ color: color.brand, fontWeight: '700' }}>{plan.meal_type}</Text>
                      {options.length > 1 && <Text style={s.note}>Tap to choose one</Text>}
                      {options.map((o) => {
                        const many = options.length > 1;
                        const on = many && (choice[`${plan.id}|${i + 1}`] ?? options[0].id) === o.id;
                        return (
                          <Pressable key={o.id} disabled={!many} accessibilityState={{ selected: on }}
                            onPress={() => setChoice({ ...choice, [`${plan.id}|${i + 1}`]: o.id })}
                            style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 4, borderRadius: 10, borderWidth: 2, borderColor: on ? color.brand : 'transparent' }}>
                            <DishImage url={o.image_url} size={56} />
                            <Text style={{ flex: 1, fontSize: 16, color: color.text }}>{on ? '✓ ' : ''}{o.name}</Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  ))}
                </View>
              );
            })}

            <Text style={bold}>Start date</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {dates.map((d) => (
                <Pressable key={d.value} onPress={() => setStart(d.value)} accessibilityState={{ selected: start === d.value }}
                  style={[s.input, start === d.value && { borderColor: color.brand, borderWidth: 2 }]}>
                  <Text style={{ color: color.text }}>{d.label}</Text>
                </Pressable>
              ))}
            </View>
            <Field placeholder="Delivery address" value={address} onChangeText={setAddress} multiline />
            <Button title={total ? `Start delivery, ₹${total}` : 'Start delivery'} onPress={subscribe} busy={busy} />
            <Text style={s.note}>Pay by cash or UPI.</Text>
          </ScrollView>
        )}
      </Modal>
    </View>
  );
}
