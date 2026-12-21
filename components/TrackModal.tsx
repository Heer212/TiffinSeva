import { useCallback, useEffect, useState } from 'react';
import { Modal, Text, View } from 'react-native';
import MapView, { Marker } from 'react-native-maps';
import { supabase } from '../lib/supabase';
import { Button, s } from './ui';

type Point = { lat: number; lng: number; updated_at: string };

export function TrackModal({ orderId, close }: { orderId: string; close: () => void }) {
  const [point, setPoint] = useState<Point | null>(null);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    const { data, error } = await supabase.from('delivery_locations')
      .select('lat,lng,updated_at').eq('order_id', orderId).maybeSingle();
    setError(error ? error.message : '');
    if (data) setPoint(data);
  }, [orderId]);

  useEffect(() => {
    load();
    const channel = supabase.channel(`track-${orderId}-${Math.random()}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'delivery_locations', filter: `order_id=eq.${orderId}` }, () => { load(); })
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [orderId, load]);

  const coordinate = point && { latitude: point.lat, longitude: point.lng };

  return (
    <Modal visible animationType="slide" onRequestClose={close}>
      <View style={{ flex: 1 }}>
        {coordinate ? (
          <MapView style={{ flex: 1 }} region={{ ...coordinate, latitudeDelta: 0.01, longitudeDelta: 0.01 }}>
            <Marker coordinate={coordinate} title="Your tiffin" />
          </MapView>
        ) : (
          <View style={s.screen}><Text style={s.note}>Waiting for the delivery location.</Text></View>
        )}
        <View style={{ padding: 16, paddingBottom: 32, gap: 8, backgroundColor: '#fff' }}>
          {!!error && <Text style={s.note}>Could not load location. {error}</Text>}
          {point && <Text style={s.note}>Last updated {new Date(point.updated_at).toLocaleTimeString('en-IN')}</Text>}
          <Button title="Close" onPress={close} />
        </View>
      </View>
    </Modal>
  );
}
