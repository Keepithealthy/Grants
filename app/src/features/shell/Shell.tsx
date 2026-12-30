import { useLayoutEffect, useRef } from 'react';
import type { ReactNode } from 'react';
import { PROJECTS } from '../../lib/contract';
import type { MemberRow, ProjectCode } from '../../lib/contract';
import { formatRoute } from '../../lib/route';
import type { Route, View } from '../../lib/route';
import { CalendarIcon, InboxIcon, ListIcon, PlusIcon, ProgressIcon } from './icons';
import { ToastSlot } from './Toast';

const MENU: { view: View; label: string; Icon: () => ReactNode }[] = [
  { view: 'decyzje', label: 'Decyzje', Icon: InboxIcon },
  { view: 'terminy', label: 'Terminy', Icon: CalendarIcon },
  { view: 'w-toku', label: 'W toku', Icon: ProgressIcon },
  { view: 'programy', label: 'Programy', Icon: ListIcon },
];

interface ShellProps {
  member: MemberRow;
  route: Route;
  go: (next: Partial<Route>) => void;
  /** How many programmes wait for this person. */
  waiting: number;
  onAdd: () => void;
  /** Signing out waits for what is still being saved. */
  leaving: boolean;
  onSignOut: () => void;
  children: ReactNode;
}

export function Shell({ member, route, go, waiting, onAdd, leaving, onSignOut, children }: ShellProps) {
  const projects = PROJECTS.filter((p) => member.projects.includes(p.code));
  // All screens scroll in the same place; a new one starts at its top, where the most urgent things are.
  const main = useRef<HTMLElement>(null);
  useLayoutEffect(() => { if (main.current) main.current.scrollTop = 0; }, [route.view, route.project]);
  return (
    <div className="app">
      <aside>
        <p className="brand">Granty</p>
        {projects.length > 1 && (
          <select aria-label="Projekt" value={route.project} onChange={(e) => go({ project: e.target.value as ProjectCode })}>
            {projects.map((p) => <option key={p.code} value={p.code}>{p.name}</option>)}
          </select>
        )}
        <nav aria-label="Widoki">
          {MENU.map(({ view, label, Icon }) => (
            <a key={view} href={formatRoute({ project: route.project, view, key: null })}
               aria-current={view === route.view ? 'page' : undefined}>
              <Icon />{label}
              {view === 'decyzje' && waiting > 0 && (
                <><b aria-hidden="true">{waiting}</b><span className="vh">{waiting} do decyzji</span></>
              )}
            </a>
          ))}
        </nav>
        <button type="button" className="b add" aria-label="Dodaj program" onClick={onAdd}>
          <PlusIcon /><span>Dodaj program</span>
        </button>
        <div className="me">
          <span title={member.name}>{member.name}</span>
          <button type="button" aria-disabled={leaving || undefined} onClick={onSignOut}>Wyloguj</button>
        </div>
      </aside>
      <main ref={main} tabIndex={-1}>{children}</main>
      <ToastSlot />
    </div>
  );
}
