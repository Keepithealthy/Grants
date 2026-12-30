import { createContext, useContext, useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { Session } from '@supabase/supabase-js';
import { supabase } from '../../lib/supabase';
import { api } from '../../lib/api';
import type { MemberRow } from '../../lib/contract';

interface AuthState {
  session: Session | null;
  member: MemberRow | null;
  /** Set when an account signs in but is not on the allowlist — the one case where sign-in works and nothing else does. */
  refusal: string | null;
  loading: boolean;
  signOut: () => Promise<void>;
}

const Ctx = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [checked, setChecked] = useState(false);

  // Subscribing to an external system is what an effect is for; the state only changes in its callbacks.
  useEffect(() => {
    let live = true;
    void supabase.auth.getSession().then(({ data }) => {
      if (!live) return;
      setSession(data.session);
      setChecked(true);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_event, next) => setSession(next));
    return () => { live = false; sub.subscription.unsubscribe(); };
  }, []);

  const me = useQuery({
    queryKey: ['me', session?.user.id ?? null],
    queryFn: () => api.me(),
    enabled: Boolean(session),
    retry: false,
    staleTime: 5 * 60_000,
  });

  const signOut = async () => { await supabase.auth.signOut(); };

  const value: AuthState = {
    session,
    member: me.data ?? null,
    refusal: me.isError ? (me.error as Error).message : null,
    loading: !checked || (Boolean(session) && me.isPending),
    signOut,
  };

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth(): AuthState {
  const value = useContext(Ctx);
  if (!value) throw new Error('useAuth poza AuthProvider');
  return value;
}
