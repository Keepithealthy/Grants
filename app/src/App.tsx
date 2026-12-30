import { useEffect } from 'react';
import type { MemberRow } from './lib/contract';
import { formatRoute, useRoute } from './lib/route';
import type { View } from './lib/route';
import { supabaseConfigured } from './lib/supabase';
import { warsawToday } from './lib/queue';
import { DecidingProvider, useDecidingValue } from './data/deciding';
import { useItems } from './data/grants';
import { useAuth } from './features/auth/AuthProvider';
import { LoginScreen } from './features/auth/LoginScreen';
import { CardPanel } from './features/card/CardPanel';
import { OpenCard } from './features/card/OpenCard';
import { DecisionsScreen } from './features/decisions/DecisionsScreen';
import { Shell } from './features/shell/Shell';
import { ToastProvider } from './features/shell/Toast';

export function App() {
  const { session, member, refusal, ended, failure, retry, loading, signOut } = useAuth();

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
  if (!session || refusal) return <LoginScreen notice={refusal ?? ended} />;
  if (failure || !member) {
    return (
      <main className="full-page">
        <p role="alert">{failure ?? 'Coś poszło nie tak.'}</p>
        <button type="button" className="b" onClick={retry}>Spróbuj ponownie</button>
      </main>
    );
  }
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

const HEADINGS: Record<View, string> = { decyzje: 'Decyzje', terminy: 'Terminy', 'w-toku': 'W toku', programy: 'Programy' };
const clock = new Intl.DateTimeFormat('pl-PL', { hour: 'numeric', minute: '2-digit', timeZone: 'Europe/Warsaw' });

function Workspace({ member, onSignOut }: { member: MemberRow; onSignOut: () => void }) {
  const [route, go] = useRoute(member.projects);
  const items = useItems(route.project);
  const deciding = useDecidingValue(route, go);
  const isOwner = member.role === 'owner';

  // An address of a project this person cannot see, or a mistyped one, does not stay in the bar.
  useEffect(() => { if (window.location.hash !== formatRoute(route)) go(route, true); }, [route, go]);

  const waiting = (items.data ?? []).filter((i) => i.item_type === 'program'
    && (i.state === 'ocena' || (isOwner && i.state === 'zgoda'))).length;

  let screen;
  if (items.isPending) screen = <p className="empty">Wczytuję programy…</p>;
  else if (!items.data) {
    screen = (
      <div className="empty">
        <p role="alert">{items.error.message}</p>
        <p><button type="button" className="b" onClick={() => void items.refetch()}>Spróbuj ponownie</button></p>
      </div>
    );
  } else {
    const props = { rows: items.data, today: warsawToday(), route, go, isOwner };
    screen = route.view === 'decyzje' ? <DecisionsScreen key={route.project} {...props} /> : (
      <>
        <h1 tabIndex={-1}>{HEADINGS[route.view]}</h1>
        {route.key && <CardPanel programme={route.key} go={go}><OpenCard {...props} /></CardPanel>}
      </>
    );
  }

  return (
    <Shell member={member} route={route} go={go} waiting={waiting} onAdd={() => {}} onSignOut={onSignOut}>
      {items.isRefetchError && (
        <p className="stale" role="status">Nie udało się odświeżyć. Dane z godz. {clock.format(items.dataUpdatedAt)}.</p>
      )}
      <DecidingProvider value={deciding}>{screen}</DecidingProvider>
    </Shell>
  );
}
