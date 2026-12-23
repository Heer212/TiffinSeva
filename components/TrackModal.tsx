import { MaterialIcons } from '@expo/vector-icons';
import * as Location from 'expo-location';
import { useCallback, useEffect, useRef, useState, type ComponentProps } from 'react';
import { Animated, Linking, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import MapView, { Marker, Polyline } from 'react-native-maps';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { supabase } from '../lib/supabase';
import { color } from './ui';

type LatLng = { latitude: number; longitude: number };
type IconName = ComponentProps<typeof MaterialIcons>['name'];
type Info = {
  status: string; total: number; address: string;
  providers: { business_name: string; phone: string } | null;
  order_items: { id: string; item_name: string; qty: number }[];
};

// Set to true after adding the Google Maps API key
const MAP_ENABLED = false;

const NADIAD = { latitude: 22.6939, longitude: 72.8616, latitudeDelta: 0.06, longitudeDelta: 0.06 };

const STAGES: Record<string, { step: number; title: string; note: string; icon: IconName }> = {
  placed: { step: 0, title: 'Order placed', note: 'Waiting for the kitchen to accept', icon: 'receipt-long' },
  accepted: { step: 1, title: 'Order accepted', note: 'Cooking will start soon', icon: 'thumb-up' },
  preparing: { step: 1, title: 'Preparing your tiffin', note: 'Your food is being cooked', icon: 'soup-kitchen' },
  out_for_delivery: { step: 2, title: 'On the way', note: 'Your tiffin has left the kitchen', icon: 'two-wheeler' },
  delivered: { step: 3, title: 'Delivered', note: 'Enjoy your meal', icon: 'check-circle' },
  rejected: { step: -1, title: 'Order rejected', note: 'The kitchen could not take this order', icon: 'cancel' },
  cancelled: { step: -1, title: 'Order cancelled', note: 'This order will not be delivered', icon: 'cancel' },
};
const STEPS = ['Placed', 'Cooking', 'On the way', 'Delivered'];

// Straight-line distance in metres
function distance(a: LatLng, b: LatLng) {
  const rad = Math.PI / 180;
  const x = (b.longitude - a.longitude) * rad * Math.cos(((a.latitude + b.latitude) / 2) * rad);
  const y = (b.latitude - a.latitude) * rad;
  return Math.sqrt(x * x + y * y) * 6371000;
}

// Glides the marker to each new position instead of jumping
function useSmooth(target: LatLng | null) {
  const [pos, setPos] = useState(target);
  const current = useRef(target);
  useEffect(() => {
    const from = current.current;
    if (!target || !from) { current.current = target; setPos(target); return; }
    let step = 0;
    const timer = setInterval(() => {
      const t = ++step / 20;
      const next = {
        latitude: from.latitude + (target.latitude - from.latitude) * t,
        longitude: from.longitude + (target.longitude - from.longitude) * t,
      };
      current.current = next;
      setPos(next);
      if (step === 20) clearInterval(timer);
    }, 50);
    return () => clearInterval(timer);
  }, [target?.latitude, target?.longitude]);
  return pos;
}

// Four segments; the current one blinks softly
function Progress({ step }: { step: number }) {
  const [glow] = useState(() => new Animated.Value(1));
  useEffect(() => {
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(glow, { toValue: 0.3, duration: 700, useNativeDriver: true }),
      Animated.timing(glow, { toValue: 1, duration: 700, useNativeDriver: true }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [glow]);

  return (
    <View style={t.row}>
      {STEPS.map((label, i) => (
        <View key={label} style={{ flex: 1, gap: 6 }}>
          <View style={t.track}>
            {i <= step && <Animated.View style={[t.fill, i === step && step < 3 && { opacity: glow }]} />}
          </View>
          <Text style={[t.step, i === step && { color: color.text, fontWeight: '700' }]}>{label}</Text>
        </View>
      ))}
    </View>
  );
}

function Pin({ icon, dark }: { icon: IconName; dark?: boolean }) {
  return (
    <View style={[t.pin, dark && { backgroundColor: color.text }]}>
      <MaterialIcons name={icon} size={22} color="#fff" />
    </View>
  );
}

function Round({ icon, label, onPress, style }: { icon: IconName; label: string; onPress: () => void; style?: object }) {
  return (
    <Pressable style={[t.round, style]} onPress={onPress} accessibilityRole="button" accessibilityLabel={label}>
      <MaterialIcons name={icon} size={24} color={color.text} />
    </Pressable>
  );
}

export function TrackModal({ orderId, close }: { orderId: string; close: () => void }) {
  const insets = useSafeAreaInsets();
  const [order, setOrder] = useState<Info | null>(null);
  const [rider, setRider] = useState<(LatLng & { at: string }) | null>(null);
  const [home, setHome] = useState<LatLng | null>(null);
  const [error, setError] = useState('');
  const [ready, setReady] = useState(false);
  const [open, setOpen] = useState(false);
  const [now, setNow] = useState(Date.now());
  const map = useRef<MapView>(null);

  const load = useCallback(async () => {
    const [o, l] = await Promise.all([
      supabase.from('orders')
        .select('status,total,address,providers(business_name,phone),order_items(id,item_name,qty)')
        .eq('id', orderId).maybeSingle(),
      supabase.from('delivery_locations')
        .select('lat,lng,updated_at').eq('order_id', orderId).maybeSingle(),
    ]);
    setError(o.error?.message ?? l.error?.message ?? '');
    if (o.data) setOrder(o.data as unknown as Info);
    if (l.data) setRider({ latitude: l.data.lat, longitude: l.data.lng, at: l.data.updated_at });
  }, [orderId]);

  useEffect(() => {
    load();
    const channel = supabase.channel(`track-${orderId}-${Math.random()}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'delivery_locations', filter: `order_id=eq.${orderId}` }, () => { load(); })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'orders', filter: `id=eq.${orderId}` }, () => { load(); })
      .subscribe();
    const clock = setInterval(() => setNow(Date.now()), 15000);
    return () => { clearInterval(clock); supabase.removeChannel(channel); };
  }, [orderId, load]);

  // Turn the delivery address into a map point
  useEffect(() => {
    if (!MAP_ENABLED || !order?.address) return;
    (async () => {
      const { granted } = await Location.requestForegroundPermissionsAsync();
      if (!granted) return;
      const [found] = await Location.geocodeAsync(order.address);
      if (found) setHome({ latitude: found.latitude, longitude: found.longitude });
    })().catch(() => {});
  }, [order?.address]);

  const stage = order ? STAGES[order.status] : undefined;
  const live = order?.status === 'out_for_delivery' ? rider : null;
  const riderPos = useSmooth(live);

  const recenter = useCallback(() => {
    const points = [live, home].filter(Boolean) as LatLng[];
    if (!points.length) return;
    if (points.length === 1) {
      map.current?.animateToRegion({ ...points[0], latitudeDelta: 0.01, longitudeDelta: 0.01 });
    } else {
      map.current?.fitToCoordinates(points, { edgePadding: { top: 120, right: 60, bottom: 60, left: 60 }, animated: true });
    }
  }, [live?.latitude, live?.longitude, home]);

  useEffect(() => { if (ready) recenter(); }, [ready, recenter]);

  // About 20 km/h, with roads being longer than a straight line
  const metres = live && home ? distance(live, home) * 1.3 : null;
  const stale = live && now - new Date(live.at).getTime() > 60000;
  const eta = metres !== null && !stale ? Math.max(1, Math.ceil(metres / 333)) : null;

  const headline = eta ? `${eta} min` : stage?.title ?? 'Loading your order';
  const subline = stale ? `Location paused. Last seen ${new Date(live.at).toLocaleTimeString('en-IN')}`
    : eta && metres !== null ? `Arriving in about ${eta} min, ${metres < 1000 ? `${Math.round(metres / 10) * 10} m` : `${(metres / 1000).toFixed(1)} km`} away`
    : order?.status === 'out_for_delivery' && !live ? 'Waiting for the delivery location'
    : stage?.note ?? '';

  return (
    <Modal visible animationType="slide" onRequestClose={close}>
      <View style={{ flex: 1, backgroundColor: '#fff' }}>
        <View style={MAP_ENABLED ? { flex: 1 } : { height: insets.top + 90 }}>
          {MAP_ENABLED && <MapView ref={map} style={{ flex: 1 }} initialRegion={NADIAD} toolbarEnabled={false} onMapReady={() => setReady(true)}>
            {riderPos && live && (
              <Marker coordinate={riderPos} title="Your tiffin" anchor={{ x: 0.5, y: 0.5 }}><Pin icon="two-wheeler" /></Marker>
            )}
            {home && <Marker coordinate={home} title="Delivery address" anchor={{ x: 0.5, y: 0.5 }}><Pin icon="home" dark /></Marker>}
            {riderPos && live && home && (
              <Polyline coordinates={[riderPos, home]} strokeColor={color.brand} strokeWidth={4} lineDashPattern={[10, 8]} />
            )}
          </MapView>}
          <Round icon="arrow-back" label="Go back" onPress={close} style={{ top: insets.top + 12, left: 16 }} />
          {(live || home) && <Round icon="my-location" label="Show delivery on map" onPress={recenter} style={{ bottom: 36, right: 16 }} />}
        </View>

        <View style={[t.sheet, !MAP_ENABLED && { flex: 1, maxHeight: '100%' }]}>
          <View style={t.banner}>
            <MaterialIcons name={stage?.icon ?? 'hourglass-empty'} size={36} color="#fff" />
            <View style={{ flex: 1 }} accessibilityLiveRegion="polite">
              <Text style={t.headline}>{headline}</Text>
              {!!subline && <Text style={t.subline}>{subline}</Text>}
            </View>
          </View>

          <ScrollView style={{ flexGrow: 0 }} contentContainerStyle={{ padding: 20, paddingBottom: insets.bottom + 20, gap: 18 }}>
            {!!error && (
              <Text style={t.muted} onPress={load}>Could not load. {error} Tap to try again.</Text>
            )}
            {stage && stage.step >= 0 && <Progress step={stage.step} />}

            {!!order?.providers && (
              <View style={[t.row, t.line]}>
                <View style={{ flex: 1 }}>
                  <Text style={t.name}>{order.providers.business_name}</Text>
                  <Text style={t.muted}>Your tiffin service</Text>
                </View>
                <Pressable style={t.call} onPress={() => Linking.openURL(`tel:${order.providers!.phone}`)}
                  accessibilityRole="button" accessibilityLabel="Call tiffin service">
                  <MaterialIcons name="call" size={22} color={color.brand} />
                </Pressable>
              </View>
            )}

            {order && (
              <View style={[t.line, { gap: 8 }]}>
                <Pressable style={t.row} onPress={() => setOpen(!open)} accessibilityRole="button" accessibilityState={{ expanded: open }}>
                  <Text style={[t.name, { flex: 1 }]}>Order details, ₹{order.total}</Text>
                  <MaterialIcons name={open ? 'expand-less' : 'expand-more'} size={24} color={color.muted} />
                </Pressable>
                {open && (
                  <>
                    {order.order_items.map((i) => <Text key={i.id} style={t.muted}>{i.qty} × {i.item_name}</Text>)}
                    <Text style={t.muted}>Deliver to {order.address}</Text>
                  </>
                )}
              </View>
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const t = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  sheet: { maxHeight: '55%', marginTop: -24, backgroundColor: '#fff', borderTopLeftRadius: 24, borderTopRightRadius: 24, overflow: 'hidden', elevation: 12 },
  banner: { flexDirection: 'row', alignItems: 'center', gap: 16, backgroundColor: color.brand, padding: 20 },
  headline: { color: '#fff', fontSize: 28, fontWeight: '800' },
  subline: { color: '#fff', fontSize: 15, marginTop: 2 },
  track: { height: 6, borderRadius: 3, backgroundColor: color.line, overflow: 'hidden' },
  fill: { flex: 1, backgroundColor: color.brand },
  step: { fontSize: 12, color: color.muted },
  line: { borderTopWidth: 1, borderColor: color.line, paddingTop: 16 },
  name: { fontSize: 16, fontWeight: '700', color: color.text },
  muted: { fontSize: 14, color: color.muted },
  call: { width: 48, height: 48, borderRadius: 24, borderWidth: 1, borderColor: color.line, alignItems: 'center', justifyContent: 'center' },
  round: { position: 'absolute', width: 48, height: 48, borderRadius: 24, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', elevation: 5 },
  pin: { width: 40, height: 40, borderRadius: 20, backgroundColor: color.brand, borderWidth: 3, borderColor: '#fff', alignItems: 'center', justifyContent: 'center' },
});