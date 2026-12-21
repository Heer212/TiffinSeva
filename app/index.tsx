import { Redirect } from 'expo-router';
import { useAuth } from '../lib/auth';

export default function Index() {
  const { profile } = useAuth();
  if (!profile) return <Redirect href="/login" />;
  return <Redirect href={profile.role === 'provider' ? '/provider' : '/customer'} />;
}
