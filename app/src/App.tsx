import { useState } from 'react';
import { PROJECTS } from './lib/contract';
import type { ProjectCode } from './lib/contract';
import { supabaseConfigured } from './lib/supabase';
import { useAuth } from './features/auth/AuthProvider';
import { LoginScreen } from './features/auth/LoginScreen';

export function App() {
  const { session, member, refusal, loading, signOut } = useAuth();
  const [project, setProject] = useState<ProjectCode>('kih');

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
          <select className="select" aria-label="Projekt" value={project}
                  onChange={(e) => setProject(e.target.value as ProjectCode)}>
            {PROJECTS.map((p) => <option key={p.code} value={p.code}>{p.name}</option>)}
          </select>
        </div>
        <div className="top-right">
          <span className="who">{member?.name ?? member?.email}</span>
          <button type="button" className="btn btn-quiet" onClick={() => void signOut()}>Wyloguj</button>
        </div>
      </header>
      <main className="sheet" />
    </div>
  );
}
