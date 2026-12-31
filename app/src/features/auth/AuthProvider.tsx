import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { Session } from '@supabase/supabase-js';
import { supabase } from '../../lib/supabase';
import { ApiError, api, onSignedOut } from '../../lib/api';
import type { MemberRow } from '../../lib/contract';
import { clearDrafts } from '../../lib/drafts';

interface AuthState {
  session: Session | null;
  member: MemberRow | null;
  /** Set when an account signs in but is not on the allowlist — the one case where sign-in works and nothing else does. */
  refusal: string | null;
  /** Why the session is over, when the person did not end it. */
  ended: string | null;
  /** Set when we could not find out who has signed in. */
  failure: string | null;
  retry: () => void;
  loading: boolean;
  /** `why` is shown on the sign-in screen. */
  signOut: (why?: string) => Promise<void>;
}

const Ctx = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const client = useQueryClient();
  const [session, setSession] = useState<Session | null>(null);
  const [checked, setChecked] = useState(false);
  const [ended, setEnded] = useState<string | null>(null);
  const user = useRef<string | null>(null);
  const leaving = useRef(false);

  // Subscribing to an external system is what an effect is for; the state only changes in its callbacks.
  useEffect(() => {
    let live = true;
    const forget = () => { client.clear(); clearDrafts(); };
    const enter = (next: Session | null) => {
      // Somebody else at the same computer must not see what the last person read or began to write.
      if (next && user.current && user.current !== next.user.id) forget();
      if (next) { user.current = next.user.id; setEnded(null); }
      setSession(next);
    };
    void supabase.auth.getSession().then(({ data }) => {
      if (!live) return;
      enter(data.session);
      setChecked(true);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((event, next) => {
      if (event === 'SIGNED_OUT') {
        if (leaving.current) forget();
        else if (user.current) setEnded((why) => why ?? 'Sesja wygasła. Zaloguj się ponownie.');
        leaving.current = false;
      }
      enter(next);
    });
    onSignedOut((error, writes) => {
      // Several calls can fail at once; the one that says something was not saved must not be talked over.
      setEnded((why) => (writes ? error.message : why ?? error.message));
      void supabase.auth.signOut({ scope: 'local' });
    });
    return () => { live = false; onSignedOut(() => {}); sub.subscription.unsubscribe(); };
  }, [client]);

  const me = useQuery<MemberRow | null, ApiError>({
    queryKey: ['me', session?.user.id ?? null],
    queryFn: () => api.me(),
    enabled: Boolean(session),
    networkMode: 'always',
    retry: false,
  });
  const { refetch } = me;
  const retry = useCallback(() => void refetch(), [refetch]);

  const refused = me.isError && me.error.code === 'not_a_member';

  // Only this device: signing out on the phone must not end the work open on the computer.
  const signOut = async (why?: string) => {
    leaving.current = true;
    const { error } = await supabase.auth.signOut({ scope: 'local' });
    if (error) leaving.current = false;
    if (why) setEnded(why);
  };

  const value: AuthState = {
    session,
    // A refresh that brought no answer says nothing about who this is.
    member: me.data ?? null,
    refusal: refused ? me.error.message : null,
    ended,
    failure: me.isError && !refused && !me.data ? me.error.message : null,
    retry,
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
