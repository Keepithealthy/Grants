import { useEffect, useState } from 'react';
import type { MemberRow } from './lib/contract';
import { useRoute } from './lib/route';
import { supabaseConfigured } from './lib/supabase';
import { warsawToday } from './lib/queue';
import { DecidingProvider, useDecidingValue } from './data/deciding';
import { useItems } from './data/grants';
import { AddProgramme } from './features/add/AddProgramme';
import { useAuth } from './features/auth/AuthProvider';
import { LoginScreen } from './features/auth/LoginScreen';
import { CardPanel } from './features/card/CardPanel';
import { OpenCard } from './features/card/OpenCard';
import { DeadlinesScreen } from './features/deadlines/DeadlinesScreen';
import { DecisionsScreen } from './features/decisions/DecisionsScreen';
import { ProgrammesScreen } from './features/programmes/ProgrammesScreen';
import { ProgressScreen } from './features/progress/ProgressScreen';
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
  return <ToastProvider><Workspace member={member} onSignOut={signOut} /></ToastProvider>;
}

const clock = new Intl.DateTimeFormat('pl-PL', { hour: 'numeric', minute: '2-digit', timeZone: 'Europe/Warsaw' });

/** Whoever signs out on a shared computer cannot be kept there by a connection that never answers. */
const LEAVE_MS = 10_000;

function Workspace({ member, onSignOut }: { member: MemberRow; onSignOut: (why?: string) => Promise<void> }) {
  const [route, go] = useRoute(member.projects);
  const items = useItems(route.project);
  const deciding = useDecidingValue(route, go);
  const [adding, setAdding] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const isOwner = member.role === 'owner';
  const today = warsawToday();

  const renamed = items.data?.find((i) => route.key && i.former_key === route.key)?.key;

  // An address of a project this person cannot see, a mistyped one, or one with a programme's old key does not stay in
  // the bar. The address as it is now, not `route`: the screen may have written the first programme into it a moment ago.
  useEffect(() => { go(renamed ? { key: renamed } : {}, true); }, [route, go, renamed]);

  /** What has just been decided is saved first, under the name of the person who decided it. */
  async function leave() {
    if (leaving) return;
    setLeaving(true);
    const saved = await Promise.race([deciding.idle(), new Promise<false>((late) => setTimeout(late, LEAVE_MS, false))]);
    await onSignOut(saved ? undefined : 'Ostatnia zmiana mogła się nie zapisać. Sprawdź ją po zalogowaniu.');
    setLeaving(false);
  }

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
    const props = { rows: items.data, today, route, go, isOwner };
    const Screen = { decyzje: DecisionsScreen, terminy: DeadlinesScreen, 'w-toku': ProgressScreen, programy: ProgrammesScreen }[route.view];
    screen = (
      <>
        <Screen key={route.project} {...props} />
        {route.key && route.view !== 'decyzje' && <CardPanel programme={route.key} go={go}><OpenCard {...props} /></CardPanel>}
      </>
    );
  }

  return (
    <Shell member={member} route={route} go={go} waiting={waiting} onAdd={() => setAdding(true)}
           leaving={leaving} onSignOut={() => void leave()}>
      {items.isRefetchError && (
        <p className="stale" role="status">Nie udało się odświeżyć. Dane z godz. {clock.format(items.dataUpdatedAt)}.</p>
      )}
      <DecidingProvider value={deciding}>{screen}</DecidingProvider>
      {adding && <AddProgramme project={route.project} today={today} go={go} onClose={() => setAdding(false)} />}
    </Shell>
  );
}
