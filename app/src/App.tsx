import { useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from './lib/api';
import type { MemberRow } from './lib/contract';
import { formatRoute, useRoute } from './lib/route';
import { supabaseConfigured } from './lib/supabase';
import { useAuth } from './features/auth/AuthProvider';
import { LoginScreen } from './features/auth/LoginScreen';
import { Shell } from './features/shell/Shell';
import { ToastProvider } from './features/shell/Toast';

export function App() {
  const { session, member, refusal, loading, signOut } = useAuth();

  if (!supabaseConfigured) {
    return (
      <main className="full-page">
        <p>
          Brakuje adresu bazy albo klucza. Skopiuj <code>.env.example</code> do <code>.env.local</code> i wpisz wartości,
          które wypisuje <code>npx supabase status</code>.
        </p>
      </main>
    );
  }
  if (loading) return <main className="full-page"><p>Sprawdzam sesję…</p></main>;
  if (!session || refusal || !member) return <LoginScreen refusal={refusal} />;
  if (member.projects.length === 0) {
    return (
      <main className="full-page">
        <p>Nie masz jeszcze dostępu do żadnego projektu. Może go dać tylko Jan.</p>
        <button type="button" className="b" onClick={() => void signOut()}>Wyloguj</button>
      </main>
    );
  }
  return <ToastProvider><Workspace member={member} onSignOut={() => void signOut()} /></ToastProvider>;
}

function Workspace({ member, onSignOut }: { member: MemberRow; onSignOut: () => void }) {
  const [route, go] = useRoute(member.projects);
  const items = useQuery({ queryKey: ['items', route.project], queryFn: () => api.items(route.project) });
  const isOwner = member.role === 'owner';

  // An address of a project this person cannot see, or a mistyped one, does not stay in the bar.
  useEffect(() => { if (window.location.hash !== formatRoute(route)) go(route, true); }, [route, go]);

  const waiting = (items.data ?? []).filter((i) => i.item_type === 'program'
    && (i.state === 'ocena' || (isOwner && i.state === 'zgoda'))).length;

  return (
    <Shell member={member} route={route} go={go} waiting={waiting} onAdd={() => {}} onSignOut={onSignOut}>
      <h1>{{ decyzje: 'Decyzje', terminy: 'Terminy', 'w-toku': 'W toku', programy: 'Programy' }[route.view]}</h1>
    </Shell>
  );
}
