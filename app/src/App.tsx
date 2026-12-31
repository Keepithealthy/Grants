import { useEffect, useState } from 'react';
import { PROJECTS } from './lib/contract';
import type { MemberRow } from './lib/contract';
import { useInvitation, useRoute } from './lib/route';
import { useShortcuts } from './lib/shortcuts';
import { supabaseConfigured } from './lib/supabase';
import { overdue, warsawToday } from './lib/queue';
import { DecidingProvider, useDecidingValue } from './data/deciding';
import { useItems } from './data/grants';
import { AccessWindow } from './features/access/AccessWindow';
import { AddProgramme } from './features/add/AddProgramme';
import { useAuth } from './features/auth/AuthProvider';
import { LoginScreen } from './features/auth/LoginScreen';
import { StartScreen } from './features/auth/StartScreen';
import { DeadlinesScreen } from './features/deadlines/DeadlinesScreen';
import { DecisionsScreen } from './features/decisions/DecisionsScreen';
import { ProgrammesScreen } from './features/programmes/ProgrammesScreen';
import { ProgressScreen } from './features/progress/ProgressScreen';
import { Keys } from './features/shell/Keys';
import { MENU, Shell } from './features/shell/Shell';
import { Skeleton } from './features/shell/Skeleton';
import { ToastProvider } from './features/shell/Toast';
import { Mark } from './features/shell/icons';

export function App() {
  const { session, member, refusal, ended, failure, retry, loading, signOut } = useAuth();
  const invitation = useInvitation();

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
  // Whoever is signed in here: a link is for the person it was sent to.
  if (invitation) return <StartScreen key={invitation} token={invitation} />;
  if (loading) return <main className="full-page"><Mark /><p className="slow">Sprawdzam sesję…</p></main>;
  if (!session || refusal) return <LoginScreen notice={refusal ?? ended} />;
  if (failure || !member) {
    return (
      <main className="full-page">
        <Mark />
        <h1>Nie udało się wejść</h1>
        <p role="alert">{failure ?? 'Coś poszło nie tak.'}</p>
        <button type="button" className="button" onClick={retry}>Spróbuj ponownie</button>
      </main>
    );
  }
  if (member.projects.length === 0) {
    return (
      <main className="full-page">
        <Mark />
        <p>Nie masz dostępu do żadnego projektu. Może go dać tylko Jan.</p>
        <button type="button" className="button" onClick={() => void signOut()}>Wyloguj</button>
      </main>
    );
  }
  return <ToastProvider><Workspace member={member} onLost={retry} onSignOut={signOut} /></ToastProvider>;
}

const TITLE = document.title;
const clock = new Intl.DateTimeFormat('pl-PL', { hour: 'numeric', minute: '2-digit', timeZone: 'Europe/Warsaw' });

/** Whoever signs out on a shared computer cannot be kept there by a connection that never answers. */
const LEAVE_MS = 10_000;

interface WorkspaceProps {
  member: MemberRow;
  /** The project on the screen is not theirs any more: asks again what they see. */
  onLost: () => void;
  onSignOut: (why?: string) => Promise<void>;
}

function Workspace({ member, onLost, onSignOut }: WorkspaceProps) {
  const [route, go] = useRoute(member.projects);
  const items = useItems(route.project);
  const deciding = useDecidingValue(route, go, member.name);
  const [adding, setAdding] = useState(false);
  const [keysShown, setKeysShown] = useState(false);
  const [accessShown, setAccessShown] = useState(false);
  const [keysOn, turnKeys] = useShortcuts();
  const [leaving, setLeaving] = useState(false);
  const isOwner = member.role === 'owner';
  const today = warsawToday();

  const renamed = items.data?.find((i) => route.key && i.former_key === route.key)?.key;

  // What a tab, the history and a bookmark are called by.
  const where = items.data?.find((i) => i.key === route.key)?.title ?? MENU.find((m) => m.view === route.view)?.label;
  const project = PROJECTS.find((p) => p.code === route.project)?.name;
  useEffect(() => {
    document.title = `${where}, ${project} | Granty`;
    return () => { document.title = TITLE; };
  }, [where, project]);

  // An address of a project this person cannot see, a mistyped one, or one with a programme's old key does not stay in
  // the bar. The address as it is now, not `route`: the screen may have written the first programme into it a moment ago.
  useEffect(() => { go(renamed ? { key: renamed } : {}, true); }, [route, go, renamed]);

  const lost = items.error?.code === 'unknown_project';
  useEffect(() => { if (lost) onLost(); }, [lost, onLost]);

  /** What has just been decided is saved first, under the name of the person who decided it. */
  async function leave() {
    if (leaving) return;
    setLeaving(true);
    const saved = await Promise.race([deciding.idle(), new Promise<false>((late) => setTimeout(late, LEAVE_MS, false))]);
    await onSignOut(saved ? undefined : 'Ostatnia zmiana mogła się nie zapisać. Sprawdź ją po zalogowaniu.');
    setLeaving(false);
  }

  const rows = items.data ?? [];
  const waiting = rows.filter((i) => i.item_type === 'program' && (i.state === 'ocena' || (isOwner && i.state === 'zgoda'))).length;
  const late = rows.filter((i) => overdue(i, today)).length;

  let screen;
  if (items.isPending) screen = <Skeleton view={route.view} />;
  else if (!items.data) {
    screen = (
      <div className="empty">
        <h2>Nie udało się wczytać programów</h2>
        <p role="alert">{items.error.message}</p>
        <button type="button" className="button" onClick={() => void items.refetch()}>Spróbuj ponownie</button>
      </div>
    );
  } else {
    const Screen = { decyzje: DecisionsScreen, terminy: DeadlinesScreen, 'w-toku': ProgressScreen, programy: ProgrammesScreen }[route.view];
    screen = <Screen key={route.project} rows={rows} today={today} route={route} go={go} me={member.id} isOwner={isOwner} />;
  }

  return (
    <Shell member={member} route={route} go={go} waiting={waiting} late={late} onAdd={() => setAdding(true)} onKeys={() => setKeysShown(true)}
           onAccess={isOwner ? () => setAccessShown(true) : undefined} leaving={leaving} onSignOut={() => void leave()}>
      {items.isRefetchError && (
        <p className="stale" role="status">
          Nie udało się odświeżyć. Dane z godz. {clock.format(items.dataUpdatedAt)}.{' '}
          <button type="button" className="link" onClick={() => void items.refetch()}>Spróbuj teraz</button>
        </p>
      )}
      <DecidingProvider value={deciding}>{screen}</DecidingProvider>
      {adding && <AddProgramme project={route.project} today={today} go={go} onClose={() => setAdding(false)} />}
      {keysShown && <Keys isOwner={isOwner} on={keysOn} onTurn={turnKeys} onClose={() => setKeysShown(false)} />}
      {accessShown && <AccessWindow me={member.id} today={today} onClose={() => setAccessShown(false)} />}
    </Shell>
  );
}
