/** Every call the app makes. One place, so the contract is honoured in one place too. */
import { ERR, ERROR_TEXT_PL, RPC } from './contract';
import type {
  AccessRow, DecideArgs, ErrorCode, HistoryRow, Invited, ItemRow, MemberRow, NewItem, PersonRow, ProjectCode, ResourceRow, SavePatch,
} from './contract';
import { supabase } from './supabase';

const NOT_SAVED = 'Nic nie zostało zapisane.', DOUBT = 'Sprawdź, czy zmiana się zapisała.';

/** What went wrong, in Polish for the person and as a code for the app. */
export class ApiError extends Error {
  constructor(
    readonly code: ErrorCode | 'offline' | 'signed_out' | 'unknown',
    message: string,
    /** Whatever the database put after the code: the programmes the error is about. */
    readonly keys: string[] = [],
  ) { super(message); }

  /** The same, once there is no doubt any more. */
  notSaved = () => new ApiError(this.code, this.message.replace(DOUBT, NOT_SAVED), this.keys);
}

/** Nobody has answered, so the same can simply be sent again. Whatever the database has refused, it would refuse again. */
export const unanswered = (error: unknown): error is ApiError =>
  error instanceof ApiError && (error.code === 'offline' || error.code === 'unknown');

interface Failure { message: string; code?: string }

/**
 * Our own codes come first: a missing right and an expired session share the number 42501. `writes` decides whether the
 * person is told what happened to their change. Without an answer nobody knows, unless there was no connection to begin
 * with (`unsent`). The text of an unknown error is for the console, not for them.
 */
function readFailure({ message, code }: Failure, status: number, writes: boolean, unsent: boolean): ApiError {
  const [head = '', keys = ''] = message.split(': ');
  const known = Object.values(ERR).find((c) => c === head.trim());
  if (known) return new ApiError(known, ERROR_TEXT_PL[known], keys.split(', ').filter(Boolean));
  const saved = (known: boolean) => (!writes ? '' : ` ${known ? NOT_SAVED : DOUBT}`);
  if (status === 0) return new ApiError('offline', `Brak połączenia.${saved(unsent)}`);
  if (status === 401) {
    return new ApiError('signed_out', `Sesja wygasła. Zaloguj się ponownie${writes ? ', nic nie zostało zapisane' : ''}.`);
  }
  console.error(code, message);
  return new ApiError('unknown', `Coś poszło nie tak.${saved(status < 500)}`);
}

type SignedOut = (error: ApiError, writes: boolean) => void;
let whenSignedOut: SignedOut = () => {};
/** The database noticed that the session is over before the browser did. */
export function onSignedOut(tell: SignedOut) { whenSignedOut = tell; }

type Reply = { data: unknown; error: Failure | null; status: number };

async function settle<T>(call: PromiseLike<Reply>, writes: boolean): Promise<T> {
  const unsent = !navigator.onLine;
  const { data, error, status } = await Promise.resolve(call)
    .catch((e: unknown): Reply => ({ data: null, error: { message: String(e) }, status: 0 }));
  if (!error) return data as T;
  const failure = readFailure(error, status, writes, unsent);
  if (failure.code === 'signed_out') whenSignedOut(failure, writes);
  throw failure;
}

const read = <T>(name: string, args: Record<string, unknown>) => settle<T>(supabase.rpc(name, args), false);
const write = <T>(name: string, args: Record<string, unknown>) => settle<T>(supabase.rpc(name, args), true);

/** The Data API cuts every answer at `max_rows` (supabase/config.toml) without saying so. */
const PAGE = 1000;

async function readAll<T>(name: string, args: Record<string, unknown>): Promise<T[]> {
  const rows: T[] = [];
  for (;;) {
    const page = await settle<T[]>(supabase.rpc(name, args).range(rows.length, rows.length + PAGE - 1), false);
    rows.push(...page);
    if (page.length < PAGE) return rows;
  }
}

/**
 * The Edge Function `start`, for whoever has a link and no account yet. Nothing here says whether a password has been
 * saved: signing in with it tells that better than an answer that can get lost.
 */
async function start<T>(body: { token: string; password?: string }): Promise<T> {
  const { data, error, response } = await supabase.functions.invoke('start', { body });
  const said = error && await response?.json().catch(() => null) as { error?: string } | null;
  return settle<T>(Promise.resolve({ data, error: error && { message: said?.error ?? String(error) }, status: response?.status ?? 0 }), false);
}

export const api = {
  me: () => read<MemberRow[]>(RPC.me, {}).then((rows) => rows[0] ?? null),
  people: (project: ProjectCode) => read<PersonRow[]>(RPC.people, { p_project: project }),
  items: (project: ProjectCode) => readAll<ItemRow>(RPC.items, { p_project: project }),
  resources: (project: ProjectCode) => read<ResourceRow[]>(RPC.resources, { p_project: project }),
  history: (project: ProjectCode, key: string) => read<HistoryRow[]>(RPC.history, { p_project: project, p_key: key }),
  addOpinion: (project: ProjectCode, key: string, body: string) =>
    write<null>(RPC.addOpinion, { p_project: project, p_key: key, p_body: body }),
  decide: (project: ProjectCode, keys: string[], { to, seen, reason, question, person }: DecideArgs) =>
    write<number>(RPC.decide, {
      p_project: project, p_keys: keys, p_to: to, p_seen: seen,
      p_reason: reason ?? null, p_question: question ?? null, p_person: person ?? null,
    }),
  save: (project: ProjectCode, keys: string[], patch: SavePatch) =>
    write<number>(RPC.save, { p_project: project, p_keys: keys, p_patch: patch }),
  addItem: (project: ProjectCode, { title, itemType, relatedKey, url, deadline, anyway }: NewItem) =>
    write<string>(RPC.addItem, {
      p_project: project, p_title: title, p_item_type: itemType, p_related_key: relatedKey ?? null,
      p_url: url ?? null, p_deadline: deadline ?? null, p_anyway: anyway ?? false,
    }),
  removeItem: (project: ProjectCode, key: string) => write<number>(RPC.removeItem, { p_project: project, p_key: key }),
  access: () => read<AccessRow[]>(RPC.access, {}),
  setAccess: (member: string, project: ProjectCode, on: boolean) =>
    write<AccessRow[]>(RPC.setAccess, { p_member: member, p_project: project, p_on: on }).then((rows) => rows[0] as AccessRow),
  addPerson: (name: string, email: string, projects: ProjectCode[]) =>
    write<string>(RPC.addPerson, { p_name: name, p_email: email, p_projects: projects }),
  newLink: (member: string) => write<string>(RPC.newLink, { p_member: member }),
  invited: (token: string) => start<Invited>({ token }),
  setPassword: (token: string, password: string) => start<unknown>({ token, password }),
};
