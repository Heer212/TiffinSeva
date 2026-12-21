import type { Session } from '@supabase/supabase-js';
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { supabase } from './supabase';

export type Profile = { id: string; name: string; phone: string | null; role: 'customer' | 'provider' };
type Auth = { session: Session | null; profile: Profile | null; loading: boolean; error: string; retry: () => void };

const Ctx = createContext<Auth>(null!);
export const useAuth = () => useContext(Ctx);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [error, setError] = useState('');
  const userId = session?.user.id;

  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((_event, s) => {
      setSession(s);
      setReady(true);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  // Role comes from the profiles table, not from editable user metadata.
  const load = useCallback(async () => {
    setError('');
    if (!userId) return setProfile(null);
    const { data, error } = await supabase.from('profiles').select('id,name,phone,role').eq('id', userId).single();
    if (error) setError(error.message);
    else setProfile(data as Profile);
  }, [userId]);

  useEffect(() => { load(); }, [load]);

  const current = profile && profile.id === userId ? profile : null;
  const loading = !ready || (!!session && !current && !error);

  return <Ctx.Provider value={{ session, profile: current, loading, error, retry: load }}>{children}</Ctx.Provider>;
}
