import * as Location from 'expo-location';
import { useEffect, useRef, useState } from 'react';
import { Alert } from 'react-native';
import { supabase } from './supabase';

// Sends this phone's location for every order that is out for delivery.
// Works only while the app is open.
export function useShareLocation(orderIds: string[]) {
  const [sharing, setSharing] = useState(false);
  const [error, setError] = useState('');
  const ids = useRef(orderIds);
  ids.current = orderIds;

  useEffect(() => { if (!orderIds.length) setSharing(false); }, [orderIds.length]);

  useEffect(() => {
    if (!sharing) return;
    let stopped = false;
    let watcher: Location.LocationSubscription | undefined;
    let last: { lat: number; lng: number } | undefined;

    async function send() {
      if (!last || !ids.current.length) return;
      const point = last;
      const { error } = await supabase.from('delivery_locations')
        .upsert(ids.current.map((order_id) => ({ order_id, ...point })));
      setError(error ? error.message : '');
    }
    // Also resend while standing still, so "last updated" stays fresh
    const timer = setInterval(send, 15000);

    (async () => {
      const { granted } = await Location.requestForegroundPermissionsAsync();
      if (!granted) {
        Alert.alert('Location permission needed', 'Allow location in phone settings.');
        return setSharing(false);
      }
      const sub = await Location.watchPositionAsync(
        { accuracy: Location.Accuracy.High, timeInterval: 5000, distanceInterval: 10 },
        ({ coords }) => { last = { lat: coords.latitude, lng: coords.longitude }; send(); });
      if (stopped) sub.remove();
      else watcher = sub;
    })().catch(() => {
      Alert.alert('Could not get location', 'Turn on GPS and try again.');
      setSharing(false);
    });

    return () => { stopped = true; clearInterval(timer); watcher?.remove(); };
  }, [sharing]);

  return { sharing, setSharing, error };
}
