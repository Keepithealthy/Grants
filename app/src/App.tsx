import { useState } from 'react';
import { PROJECTS } from './lib/contract';
import type { ProjectCode } from './lib/contract';
import { supabaseConfigured } from './lib/supabase';
import { useAuth } from './features/auth/AuthProvider';
import { LoginScreen } from './features/auth/LoginScreen';
import { ItemsScreen } from './features/items/ItemsScreen';
import { ResourcesScreen } from './features/resources/ResourcesScreen';

type Tab = 'nabory' | 'zasoby';

export function App() {
  const { session, member, refusal, loading, signOut } = useAuth();
  const [project, setProject] = useState<ProjectCode>('kih');
  const [tab, setTab] = useState<Tab>('nabory');

  if (!supabaseConfigured) {
    return (
      <main className="state state-stop">
        Brakuje adresu bazy albo klucza. Skopiuj <code>.env.example</code> do <code>.env.local</code> i wpisz wartości,
        które wypisuje <code>npx supabase status</code>.
      </main>
    );
  }
  if (loading) return <main className="state">Sprawdzam sesję…</main>;
  if (!session) return <LoginScreen />;
  if (refusal) return <LoginScreen refusal={refusal} />;

  return (
    <div className="app">
      <header className="top">
        <div className="top-left">
          <span className="wordmark">Granty</span>
          <nav className="workspaces" aria-label="Przestrzeń pracy">
            {PROJECTS.map((p) => (
              <button key={p.code} type="button" aria-current={project === p.code}
                      onClick={() => setProject(p.code)}>{p.name}</button>
            ))}
          </nav>
        </div>
        <div className="top-right">
          <nav className="tabs" aria-label="Widok">
            <button type="button" aria-current={tab === 'nabory'} onClick={() => setTab('nabory')}>Nabory</button>
            <button type="button" aria-current={tab === 'zasoby'} onClick={() => setTab('zasoby')}>Zasoby</button>
          </nav>
          <span className="who">{member?.name ?? member?.email}</span>
          <button type="button" className="btn btn-quiet" onClick={() => void signOut()}>Wyloguj</button>
        </div>
      </header>

      <main className="sheet">
        {tab === 'nabory'
          ? <ItemsScreen key={project} project={project} />
          : <ResourcesScreen key={project} project={project} />}
      </main>
    </div>
  );
}
