/** Reading and writing for every screen. A row moves only when the database has said yes; nothing is guessed ahead. */
import { useCallback, useEffect, useRef, useState } from 'react';
import { focusManager, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { DefaultOptions, QueryClient, UseMutationResult, UseQueryResult } from '@tanstack/react-query';
import { ApiError, api } from '../lib/api';
import type { DecideArgs, DecideTo, HistoryRow, ItemRow, PersonRow, ProjectCode, SavePatch } from '../lib/contract';

/**
 * `always`: without it a decision made without a connection waits in silence and is sent when the connection is back,
 * maybe minutes after the person gave up on it.
 */
export const queryDefaults: DefaultOptions = {
  queries: {
    networkMode: 'always',
    refetchOnWindowFocus: true,
    refetchOnReconnect: true, // off by itself with `always`
    retry: (failures, error) => failures < 1 && error instanceof ApiError && ['offline', 'unknown'].includes(error.code),
  },
  mutations: { networkMode: 'always' },
};

/** The library notices only a hidden tab coming back; a window that stayed in sight beside another one has to count too. */
export const listenToWindow = () => focusManager.setEventListener((refresh) => {
  const back = () => refresh();
  window.addEventListener('focus', back);
  window.addEventListener('visibilitychange', back);
  return () => {
    window.removeEventListener('focus', back);
    window.removeEventListener('visibilitychange', back);
  };
});

const itemsKey = (project: ProjectCode) => ['items', project];
const historyKey = (project: ProjectCode) => ['history', project];

/** Resolves when the list and the open history are read again, or could not be; that does not change what was saved. */
const readAgain = (client: QueryClient, project: ProjectCode) => Promise.all([
  client.invalidateQueries({ queryKey: itemsKey(project) }),
  client.invalidateQueries({ queryKey: historyKey(project) }),
]);

const programmesAndApplications = (rows: ItemRow[]) => rows.filter((r) => r.item_type !== 'zadanie');

export function useItems(project: ProjectCode): UseQueryResult<ItemRow[], ApiError> {
  return useQuery<ItemRow[], ApiError>({
    queryKey: itemsKey(project), queryFn: () => api.items(project), select: programmesAndApplications,
  });
}

/** Rows as they are now, for whoever has just saved something. */
export function useCurrentItems(project: ProjectCode): () => ItemRow[] {
  const client = useQueryClient();
  return useCallback(() => client.getQueryData<ItemRow[]>(itemsKey(project)) ?? [], [client, project]);
}

export function usePeople(project: ProjectCode): UseQueryResult<PersonRow[], ApiError> {
  return useQuery<PersonRow[], ApiError>({ queryKey: ['people', project], queryFn: () => api.people(project), staleTime: 5 * 60_000 });
}

export function useHistory(project: ProjectCode, key: string | null): UseQueryResult<HistoryRow[], ApiError> {
  return useQuery<HistoryRow[], ApiError>({
    queryKey: [...historyKey(project), key], queryFn: () => api.history(project, key as string), enabled: key !== null,
  });
}

/** What the person had on screen, sent along so nobody's decision is overwritten unseen. */
export type Seen = Pick<ItemRow, 'key' | 'state' | 'decided_at' | 'deadline_on'>;

/**
 * One decision at a time; the next one waits for its turn, but not for the long list to be read again after the one
 * before it. Both functions resolve after that reading, so a later decision about the same programme starts from what is
 * true now; until then `saving` names the programme. A second call about it does nothing and resolves to null, and so
 * does one that still waits when the person signs out: it must not be saved under the name of whoever signs in next.
 */
export function useDecide(project: ProjectCode) {
  const client = useQueryClient();
  const underWay = useRef(new Set<string>());
  const last = useRef<Promise<unknown>>(Promise.resolve());
  const [shown, setShown] = useState<ReadonlySet<string>>(new Set());
  /** A decision could not be saved since somebody last asked. */
  const lost = useRef(false);
  const here = useRef(true);
  useEffect(() => {
    here.current = true;
    return () => { here.current = false; };
  }, []);

  const run = useCallback(async (keys: string[], args: DecideArgs): Promise<number | null> => {
    const ours = keys.map((key) => `${project} ${key}`);
    if (ours.some((key) => underWay.current.has(key))) return null;
    ours.forEach((key) => underWay.current.add(key));
    setShown(new Set(underWay.current));
    const mine = last.current.then(() => (here.current ? api.decide(project, keys, args) : null));
    last.current = mine.catch(() => { lost.current = true; });
    try {
      return await mine.finally(() => readAgain(client, project));
    } finally {
      ours.forEach((key) => underWay.current.delete(key));
      setShown(new Set(underWay.current));
    }
  }, [client, project]);

  const decide = useCallback((rows: Seen[], to: DecideTo, extra: Omit<DecideArgs, 'to' | 'seen'> = {}) => run(
    rows.map((r) => r.key),
    { to, ...extra, seen: Object.fromEntries(rows.map(({ key, state, decided_at, deadline_on }) => [key, { state, decided_at, deadline_on }])) },
  ), [run]);
  const undo = useCallback((keys: string[]) => run(keys, { to: 'cofnij', seen: {} }), [run]);
  const saving = useCallback((key: string) => shown.has(`${project} ${key}`), [shown, project]);

  const idle = useCallback(async () => {
    lost.current = false;
    for (let waited; waited !== last.current;) { waited = last.current; await waited; }
    return !lost.current;
  }, []);

  return { decide, undo, saving, pending: shown.size > 0, idle };
}

export function useSave(project: ProjectCode): UseMutationResult<number, ApiError, { keys: string[]; patch: SavePatch }> {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ keys, patch }) => api.save(project, keys, patch),
    onSettled: () => readAgain(client, project),
  });
}

export function useAddOpinion(project: ProjectCode): UseMutationResult<null, ApiError, { key: string; body: string }> {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ key, body }) => api.addOpinion(project, key, body),
    onSettled: () => client.invalidateQueries({ queryKey: historyKey(project) }),
  });
}

export interface NewProgramme { title: string; url: string; deadline: string; anyway: boolean }

export function useAddProgramme(project: ProjectCode): UseMutationResult<string, ApiError, NewProgramme> {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ title, url, deadline, anyway }) =>
      api.addItem(project, { title, itemType: 'program', url: url || undefined, deadline: deadline || undefined, anyway }),
    onSettled: () => readAgain(client, project),
  });
}
