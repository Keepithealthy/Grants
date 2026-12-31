import { useLayoutEffect, useRef } from 'react';
import type { MouseEvent, ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { PROJECTS } from '../../lib/contract';
import type { MemberRow, ProjectCode } from '../../lib/contract';
import { focusScreen, focusSearch } from '../../lib/focus';
import { formatRoute } from '../../lib/route';
import type { Route, View } from '../../lib/route';
import { CalendarIcon, InboxIcon, KeyboardIcon, LeaveIcon, ListIcon, Mark, MoreIcon, PeopleIcon, PlusIcon, ProgressIcon } from './icons';
import { ToastSlot } from './Toast';

export const MENU: { view: View; label: string; Icon: () => ReactNode }[] = [
  { view: 'decyzje', label: 'Decyzje', Icon: InboxIcon },
  { view: 'terminy', label: 'Terminy', Icon: CalendarIcon },
  { view: 'w-toku', label: 'W toku', Icon: ProgressIcon },
  { view: 'programy', label: 'Programy', Icon: ListIcon },
];

const initials = (name: string) => name.split(/\s+/).map((word) => word.replace(/^\P{L}+/u, '').charAt(0)).join('').slice(0, 2).toUpperCase();

interface ShellProps {
  member: MemberRow;
  route: Route;
  go: (next: Partial<Route>) => void;
  /** How many programmes wait for this person, and how many of those we take have missed their deadline. */
  waiting: number;
  late: number;
  onAdd: () => void;
  onKeys: () => void;
  /** Only for the owner. */
  onAccess?: () => void;
  /** Signing out waits for what is still being saved. */
  leaving: boolean;
  onSignOut: () => void;
  children: ReactNode;
}

export function Shell({ member, route, go, waiting, late, onAdd, onKeys, onAccess, leaving, onSignOut, children }: ShellProps) {
  const projects = PROJECTS.filter((p) => member.projects.includes(p.code));
  const account = useRef<HTMLDivElement>(null);
  // All screens scroll in the same place; a new one starts at its top, where the most urgent things are.
  const main = useRef<HTMLElement>(null);
  useLayoutEffect(() => { if (main.current) main.current.scrollTop = 0; }, [route.view, route.project]);
  const counts: Partial<Record<View, [n: number, what: string]>> = { decyzje: [waiting, 'do decyzji'], 'w-toku': [late, 'po terminie'] };
  /** Pressed by its key and not by hand, Programy opens ready to search, before the next letter is typed. */
  const search = (event: MouseEvent) => {
    if (event.isTrusted) return;
    event.preventDefault();
    flushSync(() => go({ view: 'programy' }));
    focusSearch();
  };
  return (
    <div className="app">
      <button type="button" className="button skip" onClick={focusScreen}>Przejdź do treści</button>
      <aside className="frame">
        <p className="brand"><Mark />Granty</p>
        {projects.length > 1 && (
          <select className="project" aria-label="Projekt" value={route.project} onChange={(e) => go({ project: e.target.value as ProjectCode })}>
            {projects.map((p) => <option key={p.code} value={p.code}>{p.name}</option>)}
          </select>
        )}
        <nav className="menu" aria-label="Widoki">
          {MENU.map(({ view, label, Icon }) => {
            const [n, what] = counts[view] ?? [0, ''];
            return (
              <a key={view} href={formatRoute({ project: route.project, view, key: null })}
                 aria-current={view === route.view ? 'page' : undefined} {...(view === 'programy' && { onClick: search, 'aria-keyshortcuts': '/' })}>
                <Icon />{label}{view === 'programy' && <kbd aria-hidden="true">/</kbd>}
                {n > 0 && <><b className={view === 'w-toku' ? 'late' : undefined} title={`${n} ${what}`} aria-hidden="true">{n}</b><span className="vh">{n} {what}</span></>}
              </a>
            );
          })}
        </nav>
        <button type="button" className="button add" aria-label="Dodaj program" onClick={onAdd}>
          <PlusIcon /><span>Dodaj program</span>
        </button>
        <button type="button" className="account" popoverTarget="account">
          <span className="initials" aria-hidden="true">{initials(member.name)}</span>
          <span className="vh">Konto: </span><span className="ellipsis">{member.name}</span><MoreIcon />
        </button>
        <div id="account" popover="auto" className="popup" ref={account}>
          <p className="meta">Zalogowano jako {member.name}</p>
          {onAccess && <button type="button" onClick={() => { account.current?.hidePopover(); onAccess(); }}><PeopleIcon />Dostęp</button>}
          <button type="button" aria-keyshortcuts="?" onClick={() => { account.current?.hidePopover(); onKeys(); }}>
            <KeyboardIcon />Skróty klawiszowe<kbd aria-hidden="true">?</kbd>
          </button>
          <button type="button" aria-disabled={leaving || undefined} onClick={onSignOut}><LeaveIcon />{leaving ? 'Zapisuję i wylogowuję…' : 'Wyloguj'}</button>
        </div>
      </aside>
      <main ref={main} tabIndex={-1}>{children}</main>
      <ToastSlot place="page" />
    </div>
  );
}
