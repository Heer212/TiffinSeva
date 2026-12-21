import * as Location from 'expo-location';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Modal, ScrollView, Text, View } from 'react-native';
import MapView, { Marker, Polyline } from 'react-native-maps';
import { supabase } from '../lib/supabase';
import { Button, color, s } from './ui';

type LatLng = { latitude: number; longitude: number };
type Info = {
  status: string; total: number; address: string;
  providers: { business_name: string } | null;
  order_items: { id: string; item_name: string; qty: number }[];
};

const STEPS = ['Order placed', 'Preparing your tiffin', 'Out for delivery', 'Delivered'];
// Match these keys to the status values in your orders table
const STEP_OF: Record<string, number> = {
  placed: 0,
  accepted: 1,
  preparing: 1,
  out_for_delivery: 2,
  delivered: 3,
};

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

function Pin({ icon }: { icon: string }) {
  return (
    <View style={{ backgroundColor: '#fff', borderRadius: 22, padding: 6, elevation: 4 }}>
      <Text style={{ fontSize: 22 }}>{icon}</Text>
    </View>
  );
}

export function TrackModal({ orderId, close }: { orderId: string; close: () => void }) {
  const [order, setOrder] = useState<Info | null>(null);
  const [rider, setRider] = useState<(LatLng & { at: string }) | null>(null);
  const [home, setHome] = useState<LatLng | null>(null);
  const [error, setError] = useState('');
  const [ready, setReady] = useState(false);
  const [now, setNow] = useState(Date.now());
  const map = useRef<MapView>(null);

  const load = useCallback(async () => {
    const [o, l] = await Promise.all([
      supabase.from('orders')
        .select('status,total,address,providers(business_name),order_items(id,item_name,qty)')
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
    if (!order?.address) return;
    (async () => {
      const { granted } = await Location.requestForegroundPermissionsAsync();
      if (!granted) return;
      const [found] = await Location.geocodeAsync(order.address);
      if (found) setHome({ latitude: found.latitude, longitude: found.longitude });
    })().catch(() => {});
  }, [order?.address]);

  const step = order ? STEP_OF[order.status] ?? 0 : 0;
  const live = step === 2 && rider ? rider : null;
  const riderPos = useSmooth(live);

  useEffect(() => {
    const points = [live, home].filter(Boolean) as LatLng[];
    if (!ready || !points.length) return;
    if (points.length === 1) {
      map.current?.animateToRegion({ ...points[0], latitudeDelta: 0.01, longitudeDelta: 0.01 });
    } else {
      map.current?.fitToCoordinates(points, { edgePadding: { top: 80, right: 60, bottom: 60, left: 60 }, animated: true });
    }
  }, [ready, live?.latitude, live?.longitude, home]);

  // About 20 km/h, with roads being longer than a straight line
  const eta = live && home ? Math.max(1, Math.ceil((distance(live, home) * 1.3) / 333)) : null;
  const stale = live && now - new Date(live.at).getTime() > 60000;

  let headline = order ? STEPS[step] : 'Loading your order';
  if (order?.status === 'cancelled') {
  headline = 'Order cancelled';
} else if (order?.status === 'rejected') {
  headline = 'Order rejected';
}
  else if (eta && !stale) headline = `Arriving in about ${eta} min`;

  return (
    <Modal visible animationType="slide" onRequestClose={close}>
      <View style={{ flex: 1, backgroundColor: '#fff' }}>
        <MapView ref={map} style={{ flex: 1 }} onMapReady={() => setReady(true)}>
          {riderPos && live && (
            <Marker coordinate={riderPos} title="Your tiffin" anchor={{ x: 0.5, y: 0.5 }}><Pin icon="🛵" /></Marker>
          )}
          {home && <Marker coordinate={home} title="Delivery address" anchor={{ x: 0.5, y: 0.5 }}><Pin icon="🏠" /></Marker>}
          {riderPos && live && home && (
            <Polyline coordinates={[riderPos, home]} strokeColor={color.brand} strokeWidth={3} lineDashPattern={[8, 6]} />
          )}
        </MapView>

        <ScrollView
          style={{ flexGrow: 0, maxHeight: '55%', marginTop: -20, borderTopLeftRadius: 20, borderTopRightRadius: 20, backgroundColor: '#fff' }}
          contentContainerStyle={{ padding: 20, paddingBottom: 32, gap: 10 }}
        >
          <Text style={{ fontSize: 24, fontWeight: '700', color: color.text }}>{headline}</Text>
          {!!order?.providers && <Text style={s.note}>From {order.providers.business_name}</Text>}
          {stale && <Text style={s.note}>Live location paused. Last seen {new Date(live.at).toLocaleTimeString('en-IN')}</Text>}
          {!!error && <Text style={s.note}>Could not load. {error}</Text>}

         {order && !['cancelled', 'rejected'].includes(order.status) && (
            <View style={{ marginVertical: 8 }}>
              {STEPS.map((label, i) => (
                <View key={label} style={{ flexDirection: 'row', gap: 12 }}>
                  <View style={{ alignItems: 'center' }}>
                    <View style={{ width: 16, height: 16, borderRadius: 8, borderWidth: 2, borderColor: i <= step ? color.brand : '#ccc', backgroundColor: i <= step ? color.brand : '#fff' }} />
                    {i < STEPS.length - 1 && <View style={{ width: 2, height: 22, backgroundColor: i < step ? color.brand : '#ccc' }} />}
                  </View>
                  <Text style={{ lineHeight: 18, color: i <= step ? color.text : '#999', fontWeight: i === step ? '700' : '400' }}>{label}</Text>
                </View>
              ))}
            </View>
          )}

          {order?.order_items.map((i) => <Text key={i.id} style={s.note}>{i.qty} × {i.item_name}</Text>)}
          {order && <Text style={{ fontWeight: '600', color: color.text }}>Total ₹{order.total}</Text>}
          <Button title="Close" onPress={close} />
        </ScrollView>
      </View>
    </Modal>
  );
}
