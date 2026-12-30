import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from './lib/api';
import { PROJECTS, STATES, STATE_PL } from './lib/contract';
import type { ProjectCode } from './lib/contract';
import { supabaseConfigured } from './lib/supabase';
import { useAuth } from './features/auth/AuthProvider';
import { LoginScreen } from './features/auth/LoginScreen';

export function App() {
  const { session, member, refusal, loading, signOut } = useAuth();
  const [chosen, setChosen] = useState<ProjectCode | null>(null);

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
  if (refusal || !member) return <LoginScreen refusal={refusal} />;

  const projects = PROJECTS.filter((p) => member.projects.includes(p.code));
  const project = projects.find((p) => p.code === chosen) ?? projects[0];

  return (
    <div className="app">
      <header className="top">
        <div className="top-left">
          <span className="wordmark">Granty</span>
          {project && (
            <select className="select" aria-label="Projekt" value={project.code}
                    onChange={(e) => setChosen(e.target.value as ProjectCode)}>
              {projects.map((p) => <option key={p.code} value={p.code}>{p.name}</option>)}
            </select>
          )}
        </div>
        <div className="top-right">
          <span className="who">{member.name}</span>
          <button type="button" className="btn btn-quiet" onClick={() => void signOut()}>Wyloguj</button>
        </div>
      </header>
      {project
        ? <StateCounts memberId={member.id} project={project.code} />
        : <main className="state">Nie masz jeszcze dostępu do żadnego projektu. Może go dać tylko Jan.</main>}
    </div>
  );
}

/** How many programmes there are in each state. The screens of docs/SPEC.md take its place. */
function StateCounts({ memberId, project }: { memberId: string; project: ProjectCode }) {
  const items = useQuery({ queryKey: ['items', memberId, project], queryFn: () => api.items(project) });

  if (items.isPending) return <main className="state">Wczytuję programy…</main>;
  if (items.isError) return <main className="state state-stop">{items.error.message}</main>;

  const programmes = items.data.filter((i) => i.item_type === 'program');
  return (
    <main className="sheet">
      <dl className="counts">
        {STATES.map((s) => (
          <div key={s}>
            <dt>{STATE_PL[s]}</dt>
            <dd>{programmes.filter((i) => i.state === s).length}</dd>
          </div>
        ))}
      </dl>
    </main>
  );
}
