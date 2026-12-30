/** Where things stand between today and a deadline, in percent. */
import type { ItemRow } from './contract';
import { closed, daysBetween, parseDate } from './queue';

/** How far the axis shared by all programmes reaches. */
const DAYS = 90;
const at = (days: number, all = DAYS) => Math.round(days / all * 1000) / 10;

/**
 * The way from today to the programme's own deadline: how much of it is left before the work has to start. All of it when
 * nobody knows how much work it is; null when there is no deadline ahead, or nothing to prepare any more.
 */
export function lead(row: ItemRow, today: string): number | null {
  const end = daysBetween(today, row.deadline_on ?? '');
  if (end === null || end < 0 || row.status === 'zlozone' || closed(row, today)) return null;
  return end === 0 ? 0 : at(Math.max(0, daysBetween(today, row.start_by ?? '') ?? end), end);
}

/** On an axis of ninety days that starts today: from the day work must start to the deadline; null when that is not on it. */
export function bar(row: ItemRow, today: string): { from: number; to: number } | null {
  const end = daysBetween(today, row.deadline_on ?? '');
  if (end === null || end < 0 || end > DAYS) return null;
  const start = row.status === 'zlozone' || closed(row, today) ? null : daysBetween(today, row.start_by ?? '');
  return { from: at(Math.max(0, start ?? end)), to: at(end) };
}

const monthName = new Intl.DateTimeFormat('pl-PL', { month: 'long', timeZone: 'UTC' });

/** The first day of every month on the axis; near the end the name goes before its line, where there is room for it. */
export function months(today: string): { at: number; label: string; before: boolean }[] {
  const now = parseDate(today);
  if (!now) return [];
  return [1, 2, 3].map((n) => new Date(Date.UTC(now.y, now.m - 1 + n, 1)))
    .map((first) => ({ at: at(daysBetween(today, first.toISOString().slice(0, 10)) ?? 0), label: monthName.format(first) }))
    .filter((month) => month.at <= 100)
    .map((month) => ({ ...month, before: month.at > 85 }));
}
