
import { Stack } from 'expo-router';
import { ActivityIndicator, Text, View } from 'react-native';
import { Button, s } from '../components/ui';
import { AuthProvider, useAuth } from '../lib/auth';
import { supabase } from '../lib/supabase';
import { useFonts } from 'expo-font';

function Root() {
  const { session, profile, loading, error, retry } = useAuth();

  if (loading) return <View style={s.screen}><ActivityIndicator size="large" /></View>;

  if (session && !profile) {
    return (
      <View style={s.screen}>
        <Text style={s.note}>Could not load your profile. {error}</Text>
        <Button title="Try again" onPress={retry} />
        <Button title="Log out" onPress={() => supabase.auth.signOut()} />
      </View>
    );
  }

  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Protected guard={!session}>
        <Stack.Screen name="(auth)" />
      </Stack.Protected>

      <Stack.Protected guard={!!session}>
        <Stack.Screen name="index" />
      </Stack.Protected>

      <Stack.Protected guard={profile?.role === 'customer'}>
        <Stack.Screen name="customer" />
      </Stack.Protected>

      <Stack.Protected guard={profile?.role === 'provider'}>
        <Stack.Screen name="provider" />
      </Stack.Protected>
    </Stack>
  );
}

export default function Layout() {
  const [fontsLoaded] = useFonts({
    IcoMoon: require('../assets/icomoon/icomoon.ttf'),
  });

  if (!fontsLoaded) {
    return (
      <View style={s.screen}>
        <ActivityIndicator size="large" />
      </View>
    );
  }

  return (
    <AuthProvider>
      <Root />
    </AuthProvider>
  );
}
