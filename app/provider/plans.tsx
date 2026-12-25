import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Pressable, ScrollView, Switch, Text, View } from 'react-native';
import { formatTime, TimeField } from '../../components/TimeField';
import { Button, color, Field, s } from '../../components/ui';
import { useAuth } from '../../lib/auth';
import { supabase } from '../../lib/supabase';

const days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const meals = ['breakfast', 'lunch', 'dinner'];
type Meal = { id?: string; price: string; order_cutoff: string; delivery_time: string; week: string[][] };
const emptyWeek = () => days.map(() => ['', '', '']);
const emptyMeal: Meal = { price: '', order_cutoff: '', delivery_time: '', week: emptyWeek() };

type Option = { day_of_week: number; position: number; name: string };
type Plan = {
  id: string; name: string; description: string | null; plan_type: string; meal_type: string;
  price: number; order_cutoff: string; delivery_time: string; active: boolean; plan_options: Option[];
};
type Form = {
  name: string; description: string; plan_type: string; tab: string;
  active: boolean; picked: string[]; byMeal: Record<string, Meal>;
};

function Choice({ values, value, onPick }: { values: string[]; value: string; onPick: (v: string) => void }) {
  return (
    <View style={{ flexDirection: 'row', gap: 8 }}>
      {values.map((v) => (
        <Pressable key={v} onPress={() => onPick(v)} accessibilityState={{ selected: v === value }}
          style={[s.input, { flex: 1, alignItems: 'center' }, v === value && { borderColor: color.brand, borderWidth: 2 }]}>
          <Text style={{ color: color.text }}>{v}</Text>
        </Pressable>
      ))}
    </View>
  );
}

export default function Plans() {
  const { profile } = useAuth();
  const [providerId, setProviderId] = useState('');
  const [plans, setPlans] = useState<Plan[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [form, setForm] = useState<Form | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (!profile) return;
    setLoading(true);
    setError('');
    const provider = await supabase.from('providers').select('id').eq('owner_id', profile.id).single();
    if (provider.error) {
      setError(provider.error.message);
      return setLoading(false);
    }
    setProviderId(provider.data.id);
    const { data, error } = await supabase.from('plans')
      .select('*,plan_options(day_of_week,position,name)')
      .eq('provider_id', provider.data.id).order('created_at');
    if (error) setError(error.message);
    else setPlans(data as Plan[]);
    setLoading(false);
  }, [profile?.id]);

  useEffect(() => { load(); }, [load]);

  const set = (change: Partial<Form>) => setForm((f) => (f ? { ...f, ...change } : f));

  // Plans with the same name and type are shown to everyone as one plan
  const groups = Object.values(plans.reduce<Record<string, Plan[]>>((all, p) => {
    (all[`${p.plan_type}|${p.name}`] ??= []).push(p);
    return all;
  }, {})).map((g) => g.sort((a, b) => meals.indexOf(a.meal_type) - meals.indexOf(b.meal_type)));

  function edit(group: Plan[]) {
    const byMeal: Record<string, Meal> = {};
    group.forEach((p) => {
      const week = emptyWeek();
      p.plan_options.forEach((o) => { week[o.day_of_week - 1][o.position - 1] = o.name; });
      byMeal[p.meal_type] = {
        id: p.id, price: String(p.price), week,
        order_cutoff: p.order_cutoff.slice(0, 5), delivery_time: p.delivery_time.slice(0, 5),
      };
    });
    const [first] = group;
    setForm({
      name: first.name, description: first.description ?? '', plan_type: first.plan_type,
      active: group.some((p) => p.active), picked: group.map((p) => p.meal_type), tab: first.meal_type, byMeal,
    });
  }

  const setMeal = (meal: string, change: Partial<Meal>) =>
    setForm((f) => (f ? { ...f, byMeal: { ...f.byMeal, [meal]: { ...(f.byMeal[meal] ?? emptyMeal), ...change } } } : f));

  // A saved meal cannot be removed, only hidden with the whole plan
  function toggle(meal: string) {
    if (!form) return;
    const on = form.picked.includes(meal);
    if (on && form.tab !== meal) return set({ tab: meal });
    if (on && form.byMeal[meal]?.id) return;
    const picked = meals.filter((m) => (m === meal) !== form.picked.includes(m));
    set({ picked, tab: on ? picked[0] ?? '' : meal });
  }

  async function save() {
    if (!form) return;
    const weekOf = (meal: string) => (form.byMeal[meal] ?? emptyMeal).week.map((d) => d.map((n) => n.trim()).filter(Boolean));
    const editing = form.picked.some((meal) => form.byMeal[meal]?.id);
    if (!editing && plans.some((p) => p.plan_type === form.plan_type && p.name === form.name.trim()))
      return Alert.alert('A plan with this name already exists. Tap it to edit.');
    if (!form.name.trim()) return Alert.alert('Enter the plan name');
    if (!form.picked.length) return Alert.alert('Select lunch, dinner or breakfast');
    for (const meal of form.picked) {
      const m = form.byMeal[meal] ?? emptyMeal;
      if (!/^\d{1,6}(\.\d{1,2})?$/.test(m.price) || Number(m.price) <= 0) return Alert.alert(`Enter the ${meal} price`);
      if (!m.order_cutoff || !m.delivery_time) return Alert.alert(`Select both ${meal} times`);
      if (weekOf(meal).every((d) => !d.length)) return Alert.alert(`Add the ${meal} menu for at least one day`);
    }

    setBusy(true);
    const fail = (message: string) => { setBusy(false); Alert.alert('Could not save', message); };

    // Use the photo of a menu dish with the same name
    const menu = await supabase.from('menu_items').select('name,image_url').eq('provider_id', providerId);
    const photo = (name: string) =>
      menu.data?.find((m) => m.image_url && m.name.toLowerCase() === name.toLowerCase())?.image_url ?? null;

    // The database keeps one plan per meal, so each selected meal is saved as its own plan
    for (const meal of form.picked) {
      const m = form.byMeal[meal];
      const week = weekOf(meal);
      const values = {
        name: form.name.trim(), description: form.description.trim() || null, price: Number(m.price),
        order_cutoff: m.order_cutoff, delivery_time: m.delivery_time, active: form.active,
      };
      const plan = m.id
        ? await supabase.from('plans').update(values).eq('id', m.id).select('id').single()
        : await supabase.from('plans')
          .insert({ ...values, provider_id: providerId, plan_type: form.plan_type, meal_type: meal })
          .select('id').single();
      if (plan.error) return fail(plan.error.message);
      const planId = plan.data.id as string;
      setMeal(meal, { id: planId }); // a retry then updates this plan instead of adding another

      // Upsert keeps option ids, so customers' choices stay linked
      const rows = week.flatMap((d, i) => d.map((name, j) =>
        ({ plan_id: planId, day_of_week: i + 1, position: j + 1, name, image_url: photo(name) })));
      const saved = await supabase.from('plan_options').upsert(rows, { onConflict: 'plan_id,day_of_week,position' });
      if (saved.error) return fail(saved.error.message);

      for (let i = 0; i < 7; i++) {
        const { error } = await supabase.from('plan_options').delete()
          .eq('plan_id', planId).eq('day_of_week', i + 1).gt('position', week[i].length);
        if (error) return fail(error.message);
      }
    }
    setBusy(false);
    setForm(null);
    load();
  }

  if (form) {
    return (
      <ScrollView style={{ backgroundColor: color.bg }} contentContainerStyle={{ padding: 16, gap: 12 }} keyboardShouldPersistTaps="handled">
        <Text style={s.title}>{Object.values(form.byMeal).some((m) => m.id) ? 'Edit plan' : 'Add plan'}</Text>
        <Field placeholder="Plan name" value={form.name} onChangeText={(name) => set({ name })} />
        <Field placeholder="Description (optional)" value={form.description} onChangeText={(description) => set({ description })} multiline />
        {Object.values(form.byMeal).some((m) => m.id)
          ? <Text style={s.note}>{form.plan_type}</Text>
          : <Choice values={['weekly', 'monthly']} value={form.plan_type} onPick={(plan_type) => set({ plan_type })} />}

        <Text style={s.note}>Select the meals you give. Tap a meal to set its menu.</Text>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {meals.map((meal) => (
            <Pressable key={meal} onPress={() => toggle(meal)} accessibilityState={{ selected: form.tab === meal }}
              style={[s.input, { flex: 1, alignItems: 'center' }, form.tab === meal && { borderColor: color.brand, borderWidth: 2 }]}>
              <Text style={{ color: color.text }}>{form.picked.includes(meal) ? '✓ ' : ''}{meal}</Text>
            </Pressable>
          ))}
        </View>

        {!!form.tab && (() => {
          const meal = form.tab;
          const m = form.byMeal[meal] ?? emptyMeal;
          return (
            <View key={meal} style={{ gap: 8 }}>
              <Text style={{ fontSize: 18, fontWeight: '700', color: color.brand }}>{meal} menu</Text>
              <Field placeholder={`${meal} price for the whole plan (₹)`} value={m.price} onChangeText={(price) => setMeal(meal, { price })} keyboardType="decimal-pad" />
              <TimeField label="Change or skip before" value={m.order_cutoff} onChange={(order_cutoff) => setMeal(meal, { order_cutoff })} />
              <TimeField label="Delivery time" value={m.delivery_time} onChange={(delivery_time) => setMeal(meal, { delivery_time })} />
              <Text style={s.note}>Leave a day empty for no delivery. Extra options are choices; the customer gets one.</Text>
              {days.map((day, i) => (
                <View key={day} style={{ gap: 6 }}>
                  <Text style={{ fontSize: 16, fontWeight: '700', color: color.text }}>{day}</Text>
                  {[0, 1, 2].map((j) => (j === 0 || !!m.week[i][j - 1] || !!m.week[i][j]) && (
                    <Field key={j} placeholder={j === 0 ? 'Items, e.g. Roti, sabzi, dal' : `Another option ${j + 1}`} value={m.week[i][j]}
                      onChangeText={(name) => setMeal(meal, { week: m.week.map((d, x) => x === i ? d.map((n, y) => (y === j ? name : n)) : d) })} />
                  ))}
                </View>
              ))}
            </View>
          );
        })()}
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Text style={{ color: color.text, fontSize: 16 }}>Show to customers</Text>
          <Switch value={form.active} onValueChange={(active) => set({ active })} />
        </View>
        <Button title="Save plan" onPress={save} busy={busy} />
        <Text style={s.link} onPress={() => { if (!busy) { setForm(null); load(); } }}>Cancel</Text>
      </ScrollView>
    );
  }

  if (loading) return <View style={s.screen}><ActivityIndicator size="large" /></View>;
  if (error) {
    return (
      <View style={s.screen}>
        <Text style={s.note}>Could not load plans. {error}</Text>
        <Button title="Try again" onPress={load} />
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: color.bg }}>
      <FlatList
        contentContainerStyle={{ padding: 16, gap: 12 }}
        data={groups}
        keyExtractor={(g) => g[0].id}
        ListEmptyComponent={<Text style={[s.note, { textAlign: 'center' }]}>No plans yet. Add your first plan.</Text>}
        renderItem={({ item }) => (
          <Pressable style={{ backgroundColor: '#fff', borderRadius: 10, padding: 14, gap: 4 }} onPress={() => edit(item)} accessibilityRole="button">
            <Text style={{ fontSize: 18, fontWeight: '600', color: color.text }}>{item[0].name}</Text>
            <Text style={s.note}>{item[0].plan_type}</Text>
            {item.map((p) => <Text key={p.id} style={s.note}>{p.meal_type}: ₹{p.price}, {formatTime(p.delivery_time)}</Text>)}
            {item.every((p) => !p.active) && <Text style={{ color: '#A33' }}>Hidden from customers</Text>}
          </Pressable>
        )}
      />
      <View style={{ padding: 16 }}>
        <Button title="Add plan" onPress={() => setForm({
          name: '', description: '', plan_type: 'weekly', tab: 'lunch',
          picked: ['lunch'], byMeal: {}, active: true,
        })} />
      </View>
    </View>
  );
}
