/** Dates and text folding, kept free of React so they can be tested on their own. */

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

/** Diacritics-insensitive, so typing "wniosek" finds "Wniosék" and "zlozone" finds "złożone". */
export function fold(value: string): string {
  return value.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ł/g, 'l');
}
