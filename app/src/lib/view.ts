/**
 * The reading logic of the list screen: grouping by closing month, how close a deadline is, filtering and counting.
 * Kept free of React so it can be tested on its own.
 */
import type { ItemRow, ItemType, Priority, Status } from './contract';
import { STEPS } from './contract';

export const MONTHS_PL = [
  'styczeń', 'luty', 'marzec', 'kwiecień', 'maj', 'czerwiec',
  'lipiec', 'sierpień', 'wrzesień', 'październik', 'listopad', 'grudzień',
] as const;
const MONTHS_SHORT_PL = ['sty', 'lut', 'mar', 'kwi', 'maj', 'cze', 'lip', 'sie', 'wrz', 'paź', 'lis', 'gru'] as const;

/** 'YYYY-MM-DD' only. Anything else is treated as no date rather than guessed at. */
export function parseDate(value: string | null | undefined): { y: number; m: number; d: number } | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec((value ?? '').trim());
  if (!m) return null;
  const y = Number(m[1]), mo = Number(m[2]), d = Number(m[3]);
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
  return { y, m: mo, d };
}

export function formatDay(value: string | null | undefined): string {
  const p = parseDate(value);
  return p ? `${p.d} ${MONTHS_SHORT_PL[p.m - 1]}` : '';
}

export function formatDayYear(value: string | null | undefined): string {
  const p = parseDate(value);
  return p ? `${p.d} ${MONTHS_SHORT_PL[p.m - 1]} ${p.y}` : '';
}

export function daysBetween(from: string, to: string): number | null {
  const a = parseDate(from), b = parseDate(to);
  if (!a || !b) return null;
  const ms = Date.UTC(b.y, b.m - 1, b.d) - Date.UTC(a.y, a.m - 1, a.d);
  return Math.round(ms / 86_400_000);
}

export type Urgency = 'minal' | 'pilne' | 'blisko' | 'daleko';

/** How close the closing date is. Drives the only colour the list spends on a date. */
export function urgency(deadline: string | null | undefined, today: string): Urgency | null {
  const left = deadline ? daysBetween(today, deadline) : null;
  if (left === null) return null;
  if (left < 0) return 'minal';
  if (left <= 14) return 'pilne';
  if (left <= 45) return 'blisko';
  return 'daleko';
}

export function daysLeftLabel(deadline: string | null | undefined, today: string): string {
  const left = deadline ? daysBetween(today, deadline) : null;
  if (left === null) return '';
  if (left < 0) return `${-left} dni temu`;
  if (left === 0) return 'dziś';
  if (left === 1) return 'jutro';
  return `za ${left} dni`;
}

export function stepsDone(item: Pick<ItemRow, 'steps'>): number {
  return STEPS.reduce((n, s) => n + (item.steps?.[s.key.replace('step_', '')] ? 1 : 0), 0);
}

/* ---- grouping by closing month: the spine of the screen ---- */

export interface MonthGroup { key: string; label: string; items: ItemRow[] }

export function monthKeyOf(item: Pick<ItemRow, 'deadline_on'>): string {
  const p = parseDate(item.deadline_on);
  return p ? `${p.y}-${String(p.m).padStart(2, '0')}` : 'bez';
}

export function monthLabel(key: string): string {
  if (key === 'bez') return 'bez terminu';
  const [y, m] = key.split('-');
  return `${MONTHS_PL[Number(m) - 1]} ${y}`;
}

/** Groups by closing month, earliest first; rows with no date land in one last group. */
export function groupByMonth(items: ItemRow[]): MonthGroup[] {
  const buckets = new Map<string, ItemRow[]>();
  for (const item of items) {
    const key = monthKeyOf(item);
    const bucket = buckets.get(key);
    if (bucket) bucket.push(item); else buckets.set(key, [item]);
  }
  const keys = [...buckets.keys()].sort((a, b) => (a === 'bez' ? 1 : b === 'bez' ? -1 : a < b ? -1 : a > b ? 1 : 0));
  return keys.map((key) => ({
    key,
    label: monthLabel(key),
    items: (buckets.get(key) ?? []).sort(byDeadlineThenPriority),
  }));
}

function byDeadlineThenPriority(a: ItemRow, b: ItemRow): number {
  const da = a.deadline_on ?? '', db = b.deadline_on ?? '';
  if (da !== db) return da < db ? -1 : 1;
  const pa = a.priority ?? 'P9', pb = b.priority ?? 'P9';
  if (pa !== pb) return pa < pb ? -1 : 1;
  return a.key < b.key ? -1 : a.key > b.key ? 1 : 0;
}

/* ---- filtering ---- */

export interface Filters {
  text: string;
  types: ItemType[];
  statuses: Status[];
  priorities: Priority[];
  owner: string | null;
  withDeadlineOnly: boolean;
  hideDropped: boolean;
}

export const EMPTY_FILTERS: Filters = {
  text: '', types: [], statuses: [], priorities: [], owner: null, withDeadlineOnly: false, hideDropped: true,
};

export function filtersAreEmpty(f: Filters): boolean {
  return !f.text.trim() && !f.types.length && !f.statuses.length && !f.priorities.length
    && !f.owner && !f.withDeadlineOnly && !f.hideDropped;
}

/** Diacritics-insensitive, so typing "wniosek" finds "Wniosék" and "zlozone" finds "złożone". */
export function fold(value: string): string {
  return value.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ł/g, 'l');
}

export function matchesText(item: ItemRow, text: string): boolean {
  const needle = fold(text.trim());
  if (!needle) return true;
  const haystack = fold([item.key, item.title, item.operator, item.note, item.owner, item.next_step, item.kind, item.scope]
    .filter(Boolean).join(' '));
  return needle.split(/\s+/).every((word) => haystack.includes(word));
}

export function applyFilters(items: ItemRow[], f: Filters): ItemRow[] {
  return items.filter((item) => {
    if (f.hideDropped && item.status === 'nie') return false;
    if (f.withDeadlineOnly && !item.deadline_on) return false;
    if (f.types.length && !f.types.includes(item.item_type)) return false;
    if (f.statuses.length && !(item.status && f.statuses.includes(item.status))) return false;
    if (f.priorities.length && !(item.priority && f.priorities.includes(item.priority))) return false;
    if (f.owner && item.owner !== f.owner) return false;
    return matchesText(item, f.text);
  });
}

/** The counts the header reads out as a sentence. */
export function countByStatus(items: ItemRow[]): Map<Status, number> {
  const counts = new Map<Status, number>();
  for (const item of items) {
    if (!item.status) continue;
    counts.set(item.status, (counts.get(item.status) ?? 0) + 1);
  }
  return counts;
}

export function ownersOf(items: ItemRow[]): string[] {
  return [...new Set(items.map((i) => i.owner).filter((o): o is string => Boolean(o)))].sort((a, b) => a.localeCompare(b, 'pl'));
}

export function todayIso(now: Date = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}`;
}
