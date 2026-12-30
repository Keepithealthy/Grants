/** The address after `#` is the only place that remembers where the person is, so a link shared by a colleague works. */
import { useCallback, useMemo, useSyncExternalStore } from 'react';
import type { ProjectCode } from './contract';

export const VIEWS = ['decyzje', 'terminy', 'w-toku', 'programy'] as const;
export type View = (typeof VIEWS)[number];
export interface Route { project: ProjectCode; view: View; key: string | null }

function decode(part: string): string | null {
  try { return decodeURIComponent(part) || null; } catch { return null; }
}

/** Anything unknown falls back to the first allowed project and the decisions, without a word about what was asked for. */
export function parseRoute(hash: string, allowed: ProjectCode[]): Route {
  const [project, view, key] = hash.replace(/^#?\/?/, '').split('/');
  const known = allowed.find((p) => p === project);
  if (!known || !VIEWS.includes(view as View)) return { project: known ?? (allowed[0] as ProjectCode), view: 'decyzje', key: null };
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

/** Moving to another screen or project closes the card. `replace` leaves no step for the back button. */
export function useRoute(allowed: ProjectCode[]): [Route, (next: Partial<Route>, replace?: boolean) => void] {
  const hash = useSyncExternalStore(subscribe, () => window.location.hash);
  const list = allowed.join();
  const route = useMemo(() => parseRoute(hash, list.split(',') as ProjectCode[]), [hash, list]);

  const go = useCallback((next: Partial<Route>, replace = false) => {
    const now = parseRoute(window.location.hash, list.split(',') as ProjectCode[]);
    const elsewhere = (next.view ?? now.view) !== now.view || (next.project ?? now.project) !== now.project;
    const address = formatRoute({ ...now, ...(elsewhere ? { key: null } : {}), ...next });
    if (address === window.location.hash) return;
    if (replace) window.history.replaceState(null, '', address);
    else window.history.pushState(null, '', address);
    changed();
  }, [list]);

  return [route, go];
}
