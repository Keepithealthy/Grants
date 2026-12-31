/** The address after `#` is the only place that remembers where the person is, so a link shared by a colleague works. */
import { useCallback, useMemo, useSyncExternalStore } from 'react';
import type { ProjectCode } from './contract';

export const VIEWS = ['decyzje', 'terminy', 'w-toku', 'programy'] as const;
export type View = (typeof VIEWS)[number];
export interface Route { project: ProjectCode; view: View; key: string | null }

function decode(part: string): string | null {
  try { return decodeURIComponent(part) || null; } catch { return null; }
}

/**
 * Anything unknown falls back to the first allowed project and the decisions. The programme stays, so whoever follows a
 * link into a project they cannot see learns that there is no such programme, the same as if it did not exist.
 */
export function parseRoute(hash: string, allowed: ProjectCode[]): Route {
  const [project, view, key] = hash.replace(/^#?\/?/, '').split('/');
  const known = allowed.find((p) => p === project) ?? (allowed[0] as ProjectCode);
  if (!VIEWS.includes(view as View)) return { project: known, view: 'decyzje', key: null };
  return { project: known, view: view as View, key: key ? decode(key) : null };
}

export function formatRoute({ project, view, key }: Route): string {
  return `#/${project}/${view}${key ? `/${encodeURIComponent(key)}` : ''}`;
}

const listeners = new Set<() => void>();
const changed = () => listeners.forEach((tell) => tell());

function subscribe(tell: () => void) {
  if (listeners.size === 0) window.addEventListener('hashchange', changed);
  listeners.add(tell);
  return () => {
    listeners.delete(tell);
    if (listeners.size === 0) window.removeEventListener('hashchange', changed);
  };
}

/** The secret part of an invitation link. Behind the `#` it reaches no server that the link passes on its way. */
export const invitationLink = (token: string) => `${window.location.origin}${window.location.pathname}#/start/${token}`;
/** Without the full stop or the bracket it was copied with. */
export const useInvitation = () => useSyncExternalStore(subscribe, () => /^#\/start\/(\w+)/.exec(window.location.hash)?.[1] ?? null);

export type Go = (next: Partial<Route>, replace?: boolean) => void;

/** Marks a step made inside the app, so closing a card can take it back. */
const OPENED_HERE = 'opened-here';

/** Closing a card opened in the app is one step back; one opened from a link closes in place. */
export function closeCard(go: Go) {
  if (window.history.state === OPENED_HERE) window.history.back();
  else go({ key: null }, true);
}

/** Moving to another screen or project closes the card. `replace` leaves no step for the back button. */
export function useRoute(allowed: ProjectCode[]): [Route, Go] {
  const hash = useSyncExternalStore(subscribe, () => window.location.hash);
  const list = allowed.join();
  const route = useMemo(() => parseRoute(hash, list.split(',') as ProjectCode[]), [hash, list]);

  const go = useCallback((next: Partial<Route>, replace = false) => {
    const now = parseRoute(window.location.hash, list.split(',') as ProjectCode[]);
    const elsewhere = (next.view ?? now.view) !== now.view || (next.project ?? now.project) !== now.project;
    const address = formatRoute({ ...now, ...(elsewhere ? { key: null } : {}), ...next });
    if (address === window.location.hash) return;
    if (replace) window.history.replaceState(window.history.state, '', address);
    else window.history.pushState(next.key ? OPENED_HERE : null, '', address);
    changed();
  }, [list]);

  return [route, go];
}
