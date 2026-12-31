/** Reading and writing for every screen. A row moves only when the database has said yes; nothing is guessed ahead. */
import { useCallback, useEffect, useRef, useState } from 'react';
import { focusManager, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { DefaultOptions, QueryClient, QueryKey, UseMutationResult, UseQueryResult } from '@tanstack/react-query';
import { api, unanswered } from '../lib/api';
import type { ApiError } from '../lib/api';
import type { DecideArgs, DecideTo, HistoryRow, ItemRow, PersonRow, ProjectCode } from '../lib/contract';
import { glue } from '../lib/queue';

/**
 * `always`: without it a decision made without a connection waits in silence and is sent when the connection is back,
 * maybe minutes after the person gave up on it.
 */
export const queryDefaults: DefaultOptions = {
  queries: {
    networkMode: 'always',
    refetchOnWindowFocus: true,
    refetchOnReconnect: true, // off by itself with `always`
    retry: (failures, error) => failures < 1 && unanswered(error),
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

const listAndHistory = (project: ProjectCode) => [itemsKey(project), historyKey(project)];

/**
 * What the database said, once everything under `keys` has been read again, or could not be. An answer can get lost on its
 * way, and then the first of the keys tells: `done` finds in it what the answer would have been, and what is not there has
 * not been saved. A doubt stays when that could not be read, or was only being read for the first time: that began earlier.
 */
async function readAfter<T>(client: QueryClient, sent: Promise<T>, keys: QueryKey[], done?: () => T | undefined): Promise<T> {
  const known = client.getQueryData(keys[0] as QueryKey) !== undefined;
  const failure = await sent.then(() => null, (error: unknown) => error);
  await Promise.all(keys.map((queryKey) => client.invalidateQueries({ queryKey })));
  if (!known || !unanswered(failure) || client.getQueryState(keys[0] as QueryKey)?.isInvalidated !== false) return sent;
  const answer = done?.();
  if (answer === undefined) throw failure.notSaved();
  return answer;
}

/** What Claude has written about a programme. */
const PROSE = [
  'value_text', 'contribution_text', 'state_aid_text', 'eligibility', 'consortium_text', 'obligations_text', 'deadline_note', 'why', 'blocker',
  'next_step', 'application_note',
] as const;
/** Done once, when the list comes, so that no screen tears an amount in two at the end of a line. */
const glued = (row: ItemRow): ItemRow => ({ ...row, ...Object.fromEntries(PROSE.map((name) => [name, row[name] && glue(row[name])])) });

const programmesAndApplications = (rows: ItemRow[]) => rows.filter((r) => r.item_type !== 'zadanie');

export function useItems(project: ProjectCode): UseQueryResult<ItemRow[], ApiError> {
  return useQuery<ItemRow[], ApiError>({
    queryKey: itemsKey(project), queryFn: async () => (await api.items(project)).map(glued), select: programmesAndApplications,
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
      return await readAfter(client, mine, listAndHistory(project));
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

/** Puts down who leads: the id of a person. */
export function useLead(project: ProjectCode): UseMutationResult<number, ApiError, { key: string; owner: string }> {
  const client = useQueryClient(), current = useCurrentItems(project);
  return useMutation({
    mutationFn: ({ key, owner }) => readAfter(client, api.save(project, [key], { owner }), listAndHistory(project),
      () => (current().some((r) => r.key === key && r.owner_id === owner) ? 1 : undefined)),
  });
}

export function useAddOpinion(project: ProjectCode): UseMutationResult<null, ApiError, { key: string; body: string }> {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ key, body }) => {
      const history = [...historyKey(project), key];
      const same = () => (client.getQueryData<HistoryRow[]>(history) ?? []).filter((h) => h.kind === 'opinia' && h.body === body).length;
      const before = same();
      return readAfter(client, api.addOpinion(project, key, body), [history], () => (same() > before ? null : undefined));
    },
  });
}

export interface NewProgramme { title: string; url: string; deadline: string; anyway: boolean }

/** Resolves to the key the new programme has got. */
export function useAddProgramme(project: ProjectCode): UseMutationResult<string, ApiError, NewProgramme> {
  const client = useQueryClient(), current = useCurrentItems(project);
  return useMutation({
    mutationFn: ({ title, url, deadline, anyway }) => {
      const before = current().map((r) => r.key);
      const sent = api.addItem(project, { title, itemType: 'program', url: url || undefined, deadline: deadline || undefined, anyway });
      return readAfter(client, sent, listAndHistory(project), () => current().find((r) => r.title === title && !before.includes(r.key))?.key);
    },
  });
}

/** Takes away a programme that somebody has added by hand. */
export function useRemoveProgramme(project: ProjectCode): UseMutationResult<number, ApiError, string> {
  const client = useQueryClient(), current = useCurrentItems(project);
  return useMutation({
    mutationFn: (key) => readAfter(client, api.removeItem(project, key), listAndHistory(project),
      () => (current().some((r) => r.key === key) ? undefined : 1)),
  });
}
