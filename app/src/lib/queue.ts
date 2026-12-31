/**
 * How a programme is grouped, ordered, coloured and put into words. Free of React, so it can be tested on its own.
 * The state and the day work must start come from the database; nothing here works them out again.
 */
import type { ItemRow, State, Status } from './contract';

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

/** A day so far ahead that without its year it would be taken for one that has just passed. */
const FAR = 300;
const dayAhead = (day: string, today: string) => ((daysBetween(today, day) ?? 0) > FAR ? formatDayYear(day) : formatDay(day));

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

/** Today in Warsaw as 'YYYY-MM-DD', the same day the database uses. */
export function warsawToday(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Warsaw' }).format(now);
}

/** The day of a timestamp, in Warsaw. */
export const warsawDay = (at: string): string => warsawToday(new Date(at));

export const STATE_PL: Record<State, string> = {
  ocena: 'Do oceny',
  zgoda: 'Czeka na zgodę',
  pytanie: 'Pytanie do Claude',
  w_toku: 'W toku',
  zakonczone: 'Zakończone',
  obserwujemy: 'Obserwujemy',
  odpuszczone: 'Odpuszczone',
  nie_dla_nas: 'Nie dla nas',
  odrzucone_claude: 'Odrzucone przez Claude',
  minal: 'Minął',
};

const GROUPS = ['tydzien', 'miesiac', 'pozniej', 'ciagly', 'nieznany', 'zamkniete'] as const;
export type Group = (typeof GROUPS)[number];
export const GROUP_PL: Record<Group, string> = {
  tydzien: 'Zacząć w ciągu tygodnia',
  miesiac: 'Zacząć w ciągu miesiąca',
  pozniej: 'Później',
  ciagly: 'Nabór ciągły',
  nieznany: 'Termin nieznany',
  zamkniete: 'Już zamknięte',
};

const continuous = (row: ItemRow) => !row.deadline_on && row.call_state === 'stały';
const daysLeft = (row: ItemRow, today: string) => daysBetween(today, row.deadline_on ?? '');
/** Days until work must start; without an effort the deadline itself counts. */
const slack = (row: ItemRow, today: string) => daysBetween(today, row.start_by ?? row.deadline_on ?? '');

export function groupOf(row: ItemRow, today: string): Group {
  if (closed(row, today) || (daysLeft(row, today) ?? 0) < 0) return 'zamkniete';
  const days = slack(row, today);
  if (days === null) return continuous(row) ? 'ciagly' : 'nieznany';
  return days <= 7 ? 'tydzien' : days <= 30 ? 'miesiac' : 'pozniej';
}

/** Filed, or finished: its deadline does not matter any more. */
export const filed = (row: ItemRow): boolean => row.status === 'zlozone' || row.state === 'zakonczone';

/**
 * Closed by the operator although its day has not come, or there never was one. The database has a state for it only
 * while nobody has decided.
 */
export function closed(row: ItemRow, today: string): boolean {
  return (row.state === 'minal' || (row.call_state === 'zakończony' && !filed(row))) && (daysLeft(row, today) ?? 0) >= 0;
}

/** What we took and have not filed, although its day has passed or the operator has closed the call. */
export const overdue = (row: ItemRow, today: string): boolean =>
  row.status === 'przygotowanie' && ((daysLeft(row, today) ?? 0) < 0 || closed(row, today));

/** The states in which a programme waits for somebody's answer. */
export const WAITING: (State | null)[] = ['ocena', 'zgoda', 'pytanie'];

/**
 * Red when there is too little time left to prepare, amber when at most a week is left to start. Only where somebody has
 * something to do in that time: colours on what is parked would teach people not to look at them. What we took and have not
 * filed stays red after its day, until somebody says how it ended.
 */
export function toneOf(row: ItemRow, today: string): 'danger' | 'warn' | '' {
  if (overdue(row, today)) return 'danger';
  const days = daysBetween(today, row.start_by ?? '');
  if (row.status !== 'przygotowanie' && !WAITING.includes(row.state)) return '';
  if (days === null || (daysLeft(row, today) ?? 0) < 0 || closed(row, today)) return '';
  return days < 0 ? 'danger' : days <= 7 ? 'warn' : '';
}

/** Programmes somebody has answered about on this day. A later stage of what we took is not another answer. */
export const answeredOn = (rows: ItemRow[], day: string): ItemRow[] => rows.filter((r) => (
  r.item_type === 'program' && r.decided_at && warsawDay(r.decided_at) === day
  && (r.status === 'przygotowanie' || (r.state !== 'w_toku' && r.state !== 'zakonczone'))
));

const plural = new Intl.PluralRules('pl-PL');
/** '1 program', '3 programy', '5 programów'. */
export function programmes(n: number): string {
  const form = plural.select(n);
  return `${n} ${form === 'one' ? 'program' : form === 'few' ? 'programy' : 'programów'}`;
}

export function workdays(n: number): string {
  if (n === 1) return '1 dzień';
  return `${String(n).replace('.', ',')} ${Number.isInteger(n) ? 'dni' : 'dnia'}`;
}

const inDays = (n: number) => (n === 0 ? 'dziś' : `za ${workdays(n)}`);

/** A fact nobody has found yet, the same words on every screen. */
export const NOT_GIVEN = 'nie podano';

export function deadlineShort(row: ItemRow, today: string): string {
  const days = daysLeft(row, today);
  if (closed(row, today)) return 'zamknięty';
  if (days !== null && days < 0) return 'minął';
  if (days === null) return continuous(row) ? 'ciągły' : NOT_GIVEN;
  return days === 0 ? 'dziś' : workdays(days);
}

/** For one cell of a table: the day and how far it is. */
export function deadlineCell(row: ItemRow, today: string): string {
  const days = daysLeft(row, today);
  if (days === null || closed(row, today)) return deadlineShort(row, today);
  if (days < 0) return `minął ${dayPassed(row.deadline_on ?? '', today)}`;
  return days > FAR ? formatDayYear(row.deadline_on) : `${formatDay(row.deadline_on)}, ${inDays(days)}`;
}

/** For the card: the whole date, how far it is, and the one before it when the operator moved it. */
export function deadlineParts(row: ItemRow, today: string): [when: string, far?: string] {
  const days = daysLeft(row, today);
  if (closed(row, today)) return ['nabór zamknięty'];
  if (days === null) return [continuous(row) ? 'nabór ciągły' : NOT_GIVEN];
  const day = formatDayYear(row.deadline_on), before = row.previous_deadline_on;
  const sameYear = before?.slice(0, 4) === row.deadline_on?.slice(0, 4);
  const moved = before && before !== row.deadline_on ? ` (wcześniej ${sameYear ? formatDay(before) : formatDayYear(before)})` : '';
  return days < 0 ? [`minął ${day}${moved}`] : [day, inDays(days) + moved];
}
export const deadlineLong = (row: ItemRow, today: string): string => deadlineParts(row, today).join(', ');

export function startText(row: ItemRow, today: string): string {
  const left = daysLeft(row, today), days = daysBetween(today, row.start_by ?? '');
  if (left !== null && left < 0) return overdue(row, today) ? `${workdays(-left)} po terminie` : dayPassed(row.deadline_on ?? '', today);
  if (closed(row, today)) return '';
  if (row.status === 'zlozone') return 'złożone';
  if (row.effort_days === null) return 'nakład nieznany';
  if (days === null) return `${workdays(row.effort_days)} pracy`;
  return days < 0 ? 'za mało czasu' : days === 0 ? 'zacząć dziś' : `zacząć do ${dayAhead(row.start_by ?? '', today)}`;
}

/** A call that cannot be applied to yet. */
export function openingText(row: ItemRow, today: string): string {
  if (row.opens_on) return row.opens_on > today ? `nabór rusza ${formatDayYear(row.opens_on)}` : '';
  return row.call_state === 'zapowiedziany' ? 'nabór jeszcze nie ruszył' : '';
}

/** The earlier start first, then the higher score; what has no date comes last. */
export function byStart(today: string): (a: ItemRow, b: ItemRow) => number {
  return (a, b) => (slack(a, today) ?? Infinity) - (slack(b, today) ?? Infinity)
    || (b.sort_score ?? -Infinity) - (a.sort_score ?? -Infinity)
    || a.title.localeCompare(b.title, 'pl');
}

/** For the full list: what can still be filed, the nearest first; then what has no date, what is over, and what has a result. */
export function byDeadline(today: string): (a: ItemRow, b: ItemRow) => number {
  const place = (row: ItemRow) => {
    const days = daysLeft(row, today);
    if (row.state === 'zakonczone') return [3, -(days ?? 0)] as const;
    if (row.state === 'minal' || closed(row, today) || (days ?? 0) < 0) return [2, -(days ?? 0)] as const;
    return days === null ? [1, 0] as const : [0, days] as const;
  };
  return (a, b) => {
    const [groupA, daysA] = place(a), [groupB, daysB] = place(b);
    return groupA - groupB || daysA - daysB || a.title.localeCompare(b.title, 'pl');
  };
}

/** The programmes in one state, in the order to look at them. Empty groups are left out. */
export function queue(rows: ItemRow[], state: State, today: string): { group: Group; rows: ItemRow[] }[] {
  const waiting = rows.filter((r) => r.item_type === 'program' && r.state === state).sort(byStart(today));
  return GROUPS
    .map((group) => ({ group, rows: waiting.filter((r) => groupOf(r, today) === group) }))
    .filter((g) => g.rows.length > 0);
}

export const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
/** Lower-cases a first letter for the middle of a sentence, but leaves an abbreviation such as TRL or B+R alone. */
export const inline = (text: string) => (/^\p{Lu}[\p{Lu}\d+&]/u.test(text) ? text : text.charAt(0).toLowerCase() + text.slice(1));

/**
 * Keeps on one line what is read as one thing: a number with what comes after it, "8 633 000 zł" or "3 lata", and a word of
 * one letter with the next one. In Polish neither ends a line.
 */
export const glue = (text: string): string => text
  .replace(/(?<=\d|tys\.|mln|mld) (?=[\p{L}\d])/gu, '\u00a0')
  .replace(/(?<=(?:^|[\s(])[aiouwz]) /giu, '\u00a0');

const pieces = (text: string | null, separator: string | RegExp) => (text ?? '').split(separator)
  .map((part) => capital(part.trim().replace(/\.$/, ''))).filter(Boolean);

/** A semicolon, or the end of a sentence that is not just an abbreviation. */
const SENTENCES = /;|(?<!\b(?:min|maks|np|ok|art|ust|pkt|tys|tj|tzn|r|nr|ul|dr|prof|sp|o|m\.in))\.\s+(?=\p{Lu})/u;

/** A text of several sentences as a list. */
export const sentences = (text: string | null): string[] => [...new Set(pieces(text, SENTENCES))];

/** What `missing_info` calls the fields of the card: a list of short names with commas between them. */
const FIELD_NAMES = ['termin', 'kwota', 'nakład', 'wkład', 'kto może', 'rodzaj pomocy'];

/** Nothing, or a text that only says there is nothing. */
export const notGiven = (value: string | null): boolean => !value || /^(nie podano|nie znaleziono|nieznan[aey])(?!\p{L})/iu.test(value.trim());

/** The empty fields of the card, then whatever else Claude did not find. A field that is filled in is not missing. */
export function gaps(row: ItemRow): string[] {
  const fields: [string, boolean][] = [
    ['Termin', !row.deadline_on && !continuous(row)], ['Kwota', notGiven(row.value_text)],
    ['Nakład pracy', row.effort_days === null], ['Wkład własny', notGiven(row.contribution_text)],
    ['Kto może', notGiven(row.eligibility)], ['Rodzaj pomocy', notGiven(row.state_aid_text)],
  ];
  const empty = fields.filter(([, missing]) => missing).map(([name]) => name);
  const missing = row.missing_info ?? '';
  const other = pieces(missing, missing.includes(';') ? ';' : ',')
    .filter((name) => !FIELD_NAMES.includes(name.toLowerCase()) && !fields.some(([field]) => field === name));
  return [...new Set([...empty, ...other])];
}

/** Who runs the call, what kind it is and where; only what is known. */
export function about(row: ItemRow): string {
  const place = row.country ?? row.scope;
  return [row.operator, row.kind && (row.operator ? inline(row.kind) : row.kind), notGiven(place) ? null : place].filter(Boolean).join(', ');
}

export const amount = (row: ItemRow): string => (row.value_text && !notGiven(row.value_text) ? inline(row.value_text) : 'kwota nieznana');

/** What Claude thinks of it, each from one to five; only what was given. */
export const scores = (row: ItemRow): [what: string, points: number][] =>
  ([['dopasowanie', row.fit], ['wartość', row.value_score], ['szansa', row.chance]] as const)
    .flatMap(([what, points]) => (points === null ? [] : [[what, points] as [string, number]]));

/** A day in the past: with its year when it could be taken for a later one. */
function dayPassed(day: string, today: string): string {
  return day.slice(0, 4) === today.slice(0, 4) || (daysBetween(day, today) ?? 999) < 100 ? formatDay(day) : formatDayYear(day);
}

/** 'dziś', 'wczoraj' or the day. */
export function ago(day: string, today: string): string {
  const days = daysBetween(day, today);
  return days === 0 ? 'dziś' : days === 1 ? 'wczoraj' : dayPassed(day, today);
}

/** Where and when the facts were checked; the field's own name already says "sprawdzone". */
export function checkedText(row: ItemRow, today: string): string {
  return [row.verification?.replace(/^sprawdzone /, ''), row.checked_on && ago(row.checked_on, today)].filter(Boolean).join(', ');
}

/** How far an application is, or how it ended. */
export function resultText(status: Status | null): string {
  if (status === 'przygotowanie') return 'W przygotowaniu';
  if (status === 'zlozone') return 'Złożone';
  if (status === 'przyznane') return 'Przyznane';
  return status === 'odrzucone' ? 'Odrzucone' : 'Wynik nieznany';
}

/** A decision in words, for the history and for the message after it; `detail` is what the history keeps with it. */
export function decisionText(to: Status | null, detail: string | null, from: Status | null = null): string {
  if (to === 'przygotowanie' && (from === 'zlozone' || from === 'przyznane' || from === 'odrzucone')) return 'Etap: w przygotowaniu';
  switch (to) {
    case 'nie': return `Nie dla nas${detail ? `, ${inline(detail)}` : ''}`;
    case 'wyjasnic': return `Pytanie do Claude${detail ? `: ${detail}` : ''}`;
    case 'przygotowanie': return `Bierzemy${detail ? `, prowadzi ${detail}` : ''}`;
    case 'zgoda': return 'Proponuję wziąć';
    case 'obserwuje': return 'Obserwujemy';
    case 'odpuszczone': return 'Odpuszczamy';
    case 'decyzja': return 'Wraca do oceny';
    default: return `Etap: ${resultText(to).toLowerCase()}`;
  }
}

/** The state for the full list: with the result, why it is not for us, or a note when only Claude has looked at it. */
export function stateText(row: ItemRow): string {
  if (row.item_type === 'zgloszenie' || row.state === 'zakonczone') return resultText(row.status);
  if (row.state === 'obserwujemy' && !row.decided_at) return 'Obserwujemy, wstępnie Claude';
  if (row.state === 'nie_dla_nas' && row.reason) return decisionText('nie', row.reason);
  return row.state ? STATE_PL[row.state] : '';
}

export interface Filter { text: string; state: State | ''; kind: string }

/** Without a state: everything except what Claude turned down. */
export function find(rows: ItemRow[], { text, state, kind }: Filter): ItemRow[] {
  const words = fold(text).split(/\s+/).filter(Boolean);
  return rows.filter((r) => {
    if (r.item_type === 'zadanie' || (kind && capital(r.kind ?? '') !== kind)) return false;
    if (state ? r.state !== state : r.state === 'odrzucone_claude') return false;
    const where = fold(`${r.title} ${r.operator ?? ''}`);
    return words.every((word) => where.includes(word));
  });
}

const wordsOf = (text: string) => fold(text).split(/[^\p{L}\d]+/u).filter(Boolean);

/**
 * What may be the same as something somebody is typing in, whatever its state: its name has all the words typed so far, or
 * all the words of its name have been typed. The shortest name first, because it has the least that was not typed; what
 * Claude turned down only after what somebody still looks after, unless its whole name is there.
 */
export function similar(rows: ItemRow[], title: string): ItemRow[] {
  const typed = wordsOf(title);
  if (typed.join('').length < 3) return [];
  const whole = (name: string[]) => name.length > 1 && name.every((word) => typed.includes(word));
  const begun = (name: string[]) => typed.every((word) => name.some((w) => w.startsWith(word)));
  const later = (r: ItemRow) => Number(r.state === 'odrzucone_claude' && !whole(wordsOf(r.title)));
  return rows.filter((r) => r.item_type !== 'zadanie' && (whole(wordsOf(r.title)) || begun(wordsOf(r.title))))
    .sort((a, b) => later(a) - later(b) || a.title.length - b.title.length);
}

/** Every kind the list can show in this state, once: the import writes some with a small letter. */
export const kinds = (rows: ItemRow[], state: State | ''): string[] =>
  [...new Set(find(rows, { text: '', state, kind: '' }).flatMap((r) => (r.kind ? [capital(r.kind)] : [])))].sort((a, b) => a.localeCompare(b, 'pl'));
