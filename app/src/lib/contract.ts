/**
 * The interface between the database (supabase/**) and this app.
 *
 * One source of truth for names, codes and shapes; docs/CONTRACT.md explains every item in prose. When the two
 * disagree, fix both in the same change.
 *
 * Conventions
 * - Every call is an RPC in the exposed schema `api`; no table is reachable from the browser.
 * - RPC arguments are snake_case with a `p_` prefix, exactly as Postgres declares them.
 * - Dates are 'YYYY-MM-DD' strings and timestamps are ISO 8601 strings.
 */

export const API_SCHEMA = 'api' as const;
export const CONTRACT_VERSION = 1 as const;

/* Errors. Each RPC raises its code as the message, so error.message below is the whole vocabulary. */
export const ERR = {
  NOT_MEMBER: 'not_a_member',
  NOT_OWNER: 'not_an_owner',
  UNKNOWN_PROJECT: 'unknown_project',
  UNKNOWN_ITEM: 'unknown_item',
  UNKNOWN_FIELD: 'unknown_field',
  BAD_VALUE: 'bad_value',
  NOT_YOUR_ROW: 'not_your_row',
} as const;
export type ErrorCode = (typeof ERR)[keyof typeof ERR];

export const ERROR_TEXT_PL: Record<ErrorCode, string> = {
  not_a_member: 'To konto nie ma dostępu. Poproś właścicielkę o dopisanie Twojego adresu.',
  not_an_owner: 'Tę operację może wykonać tylko właścicielka.',
  unknown_project: 'Nie znaleziono tej przestrzeni pracy.',
  unknown_item: 'Nie znaleziono tej pozycji — mogła zostać usunięta. Odśwież widok.',
  unknown_field: 'Tego pola nie da się zapisać z poziomu aplikacji.',
  bad_value: 'Ta wartość tu nie pasuje.',
  not_your_row: 'Usuwać można tylko pozycje dopisane ręcznie.',
};

/** Turns whatever supabase-js hands back into Polish the owner can act on. */
export function errorTextPl(error: { message?: string } | null | undefined): string {
  const message = (error?.message ?? '').trim();
  for (const code of Object.values(ERR)) {
    if (message.startsWith(code)) return ERROR_TEXT_PL[code];
  }
  if (/failed to fetch|networkerror/i.test(message)) return 'Brak połączenia z bazą. Sprawdź, czy lokalny stack działa.';
  return message || 'Coś poszło nie tak.';
}

/* Workspaces. The two the dashboard was built around; `code` is what every RPC takes as p_project. */
export const PROJECTS = [
  { code: 'kih', name: 'Keep It Healthy' },
  { code: 'senior', name: 'Senior' },
] as const;
export type ProjectCode = (typeof PROJECTS)[number]['code'];

/* Vocabularies. The database enforces all three; these must stay identical to the check constraints. */
export const ITEM_TYPES = ['program', 'zgloszenie', 'zadanie'] as const;
export type ItemType = (typeof ITEM_TYPES)[number];
export const ITEM_TYPE_PL: Record<ItemType, string> = {
  program: 'nabór',
  zgloszenie: 'zgłoszenie',
  zadanie: 'zadanie',
};

export const PROGRAMME_STATUSES = ['decyzja', 'przygotowanie', 'zlozone', 'przyznane', 'odrzucone', 'obserwuje', 'wyjasnic', 'nie'] as const;
export const TASK_STATUSES = ['otwarte', 'zrobione'] as const;
export type Status = (typeof PROGRAMME_STATUSES)[number] | (typeof TASK_STATUSES)[number];

export const STATUS_PL: Record<Status, string> = {
  decyzja: 'do decyzji',
  przygotowanie: 'w przygotowaniu',
  zlozone: 'złożone',
  przyznane: 'przyznane',
  odrzucone: 'odrzucone',
  obserwuje: 'obserwuję',
  wyjasnic: 'do wyjaśnienia',
  nie: 'odpuszczone',
  otwarte: 'otwarte',
  zrobione: 'zrobione',
};

/** Which statuses a row may take, by its type. The database refuses anything else with bad_value. */
export function statusesFor(itemType: ItemType): readonly Status[] {
  return itemType === 'zadanie' ? TASK_STATUSES : PROGRAMME_STATUSES;
}

export const PRIORITIES = ['P0', 'P1', 'P2', 'P3', 'P4'] as const;
export type Priority = (typeof PRIORITIES)[number];

/** The seven steps of putting an application together, in the order they happen. */
export const STEPS = [
  { key: 'step_regulamin', short: 'reg', label: 'regulamin przeczytany' },
  { key: 'step_warunki', short: 'war', label: 'warunki sprawdzone' },
  { key: 'step_budzet', short: 'bud', label: 'budżet policzony' },
  { key: 'step_dokumenty', short: 'dok', label: 'dokumenty zebrane' },
  { key: 'step_wniosek', short: 'wni', label: 'wniosek napisany' },
  { key: 'step_kontrola', short: 'kon', label: 'sprawdzony' },
  { key: 'step_wyslany', short: 'wys', label: 'wysłany' },
] as const;
export type StepKey = (typeof STEPS)[number]['key'];

/* Shapes returned by the reading RPCs. Every value already is coalesce(person, import). */
export interface ItemRow {
  key: string;
  item_type: ItemType;
  title: string;
  operator: string | null;
  kind: string | null;
  scope: string | null;
  country: string | null;
  call_state: string | null;
  opens_on: string | null;
  deadline_on: string | null;
  deadline_note: string | null;
  value_text: string | null;
  contribution_text: string | null;
  state_aid_text: string | null;
  eligibility: string | null;
  trl_text: string | null;
  consortium_text: string | null;
  obligations_text: string | null;
  missing_info: string | null;
  url: string | null;
  doc_url: string | null;
  verification: string | null;
  checked_on: string | null;
  applies_to: string | null;
  sort_score: number | null;
  fit: number | null;
  effort: number | null;
  chance: number | null;
  assessment: string | null;
  why: string | null;
  blocker: string | null;
  application_note: string | null;
  status: Status | null;
  priority: Priority | null;
  working_deadline: string | null;
  next_step: string | null;
  next_step_due: string | null;
  owner: string | null;
  owner_before: string | null;
  note: string | null;
  folder_url: string | null;
  reason: string | null;
  submitted_on: string | null;
  pinned: boolean;
  reviewed_at: string | null;
  handed_over_at: string | null;
  handover_text: string | null;
  added_by_hand: boolean;
  changed_at: string | null;
  related_key: string | null;
  steps: Record<string, boolean>;
  links: { key: string; type: string | null; note: string | null }[];
}

export interface ResourceRow {
  key: string;
  resource_group: string | null;
  name: string;
  type_text: string | null;
  country: string | null;
  description: string | null;
  state_note: string | null;
  url: string | null;
  verification: string | null;
  checked_on: string | null;
  purpose: string | null;
  usefulness: number | null;
  opportunity_keys: string[];
}

export interface MemberRow { id: string; email: string; name: string | null; role: 'owner' | 'member' }
export interface HistoryRow { changed_at: string; from_status: string | null; to_status: string | null; changed_by_name: string | null }

/** Everything api.save accepts. Anything else is refused by the database with unknown_field. */
export interface SavePatch {
  status?: Status | null;
  priority?: Priority | null;
  due_on?: string | null;
  working_deadline?: string | null;
  next_step?: string | null;
  next_step_due?: string | null;
  owner?: string | null;
  owner_before?: string | null;
  note?: string | null;
  folder_url?: string | null;
  reason?: string | null;
  submitted_on?: string | null;
  pinned?: boolean;
  reviewed_at?: string | null;
  handed_over_at?: string | null;
  handover_text?: string | null;
  step_regulamin?: boolean;
  step_warunki?: boolean;
  step_budzet?: boolean;
  step_dokumenty?: boolean;
  step_wniosek?: boolean;
  step_kontrola?: boolean;
  step_wyslany?: boolean;
}

export const RPC = {
  me: 'me',
  items: 'items',
  resources: 'resources',
  save: 'save',
  addItem: 'add_item',
  removeItem: 'remove_item',
  history: 'history',
} as const;
