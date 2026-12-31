import { describe, expect, it } from 'vitest';
import type { ItemRow } from './contract';
import {
  GROUP_PL, about, amount, answeredOn, byDeadline, byStart, checkedText, daysBetween, deadlineCell, deadlineLong, deadlineShort, decisionText, find, fold, formatDay, formatDayYear,
  gaps, glue, groupOf, kinds, openingText, overdue, parseDate, programmes, queue, scores, sentences, similar, startText, stateText, toneOf, warsawToday,
  workdays,
} from './queue';

const today = '2027-01-10';
let made = 0;
/** A programme with nothing filled in but its name; every test names what it needs. */
export function row(given: Partial<ItemRow> = {}): ItemRow {
  made += 1;
  return {
    key: `OPP-${made}`, item_type: 'program', title: `Program ${made}`, state: 'ocena', status: 'decyzja', call_state: 'aktywny',
    operator: null, kind: null, deadline_on: null, previous_deadline_on: null, effort_days: null, start_by: null, sort_score: null,
    value_text: null, contribution_text: null, country: null, scope: null, fit: null, value_score: null, chance: null, decided_at: null, eligibility: null, state_aid_text: null, missing_info: null, blocker: null,
    ...given,
  } as ItemRow;
}

describe('dates', () => {
  it('reads only a full ISO date and refuses anything else', () => {
    expect(parseDate('2027-01-20')).toEqual({ y: 2027, m: 1, d: 20 });
    expect(parseDate('20.01.2027')).toBeNull();
    expect(parseDate('I kwartał 2027')).toBeNull();
    expect(parseDate('2027-13-01')).toBeNull();
    expect(parseDate(null)).toBeNull();
  });

  it('writes a day the way a Pole reads it', () => {
    expect(formatDay('2027-01-20')).toBe('20 sty');
    expect(formatDay('2027-10-03')).toBe('3 paź');
    expect(formatDayYear('2027-10-03')).toBe('3 paź 2027');
    expect(formatDay(null)).toBe('');
  });

  it('counts days between two dates, across the change to summer time too', () => {
    expect(daysBetween('2027-01-20', '2027-02-01')).toBe(12);
    expect(daysBetween('2027-03-27', '2027-03-29')).toBe(2);
    expect(daysBetween('2027-01-20', '2027-01-10')).toBe(-10);
    expect(daysBetween('2027-01-20', 'wkrótce')).toBeNull();
  });
});

describe('the end of a line', () => {
  it('never comes after a number, or after a word of one letter', () => {
    const joined = (text: string) => glue(text).replaceAll('\u00a0', '_');
    expect(joined('do 8 633 000 zł, w tym 3 tys. gotówki')).toBe('do 8_633_000_zł, w_tym 3_tys._gotówki');
    expect(joined('1,5 mln EUR (z czego 150 tys. EUR) i 60% kosztów')).toBe('1,5_mln_EUR (z_czego 150_tys._EUR) i_60% kosztów');
    expect(joined('A także 8 dni i 12 osób')).toBe('A_także 8_dni i_12_osób');
    expect(joined('Do 31.12.2027 r. albo przez 3 lata')).toBe('Do 31.12.2027_r. albo przez 3_lata');
  });
});

describe('search', () => {
  it('ignores diacritics and letter case', () => {
    expect(fold('Złożone')).toBe('zlozone');
    expect(fold('ŁÓDZKIE')).toBe('lodzkie');
  });
});

describe('what a row says', () => {
  const cases: [string, Partial<ItemRow>, string | null, string, string, string][] = [
    // what, row, group, tone, deadline, start
    ['too late to prepare', { deadline_on: '2027-01-20', effort_days: 10, start_by: '2027-01-06' }, 'tydzien', 'danger', '10 dni', 'za mało czasu'],
    ['start today', { deadline_on: '2027-01-24', effort_days: 10, start_by: '2027-01-10' }, 'tydzien', 'warn', '14 dni', 'zacząć dziś'],
    ['start in seven days', { deadline_on: '2027-01-31', effort_days: 10, start_by: '2027-01-17' }, 'tydzien', 'warn', '21 dni', 'zacząć do 17 sty'],
    ['start in eight days', { deadline_on: '2027-02-01', effort_days: 10, start_by: '2027-01-18' }, 'miesiac', '', '22 dni', 'zacząć do 18 sty'],
    ['start in a year', { deadline_on: '2028-01-04', effort_days: 3, start_by: '2027-12-30' }, 'pozniej', '', '359 dni', 'zacząć do 30 gru 2027'],
    ['start in thirty days', { deadline_on: '2027-02-23', effort_days: 10, start_by: '2027-02-09' }, 'miesiac', '', '44 dni', 'zacząć do 9 lut'],
    ['start in thirty-one days', { deadline_on: '2027-02-24', effort_days: 10, start_by: '2027-02-10' }, 'pozniej', '', '45 dni', 'zacząć do 10 lut'],
    ['tomorrow, effort unknown', { deadline_on: '2027-01-11' }, 'tydzien', '', '1 dzień', 'nakład nieznany'],
    ['today, effort unknown', { deadline_on: '2027-01-10' }, 'tydzien', '', 'dziś', 'nakład nieznany'],
    ['passed', { deadline_on: '2027-01-09', state: 'minal' }, null, '', 'minął', '9 sty'],
    ['closed by the operator before its day', { deadline_on: '2027-02-09', state: 'minal', call_state: 'zakończony' }, null, '', 'zamknięty', ''],
    ['closed by the operator while it waits for consent', { deadline_on: '2027-02-09', state: 'zgoda', call_state: 'zakończony', effort_days: 10, start_by: '2027-01-12' }, 'zamkniete', '', 'zamknięty', ''],
    ['closed while we prepare, without a day', { state: 'w_toku', status: 'przygotowanie', call_state: 'zakończony' }, 'zamkniete', 'danger', 'zamknięty', ''],
    ['taken, not filed, and passed', { deadline_on: '2027-01-08', effort_days: 3, start_by: '2027-01-04', state: 'w_toku', status: 'przygotowanie' }, 'zamkniete', 'danger', 'minął', '2 dni po terminie'],
    ['parked, with too little time', { deadline_on: '2027-01-20', effort_days: 10, start_by: '2027-01-06', state: 'obserwujemy', status: 'obserwuje' }, null, '', '10 dni', 'za mało czasu'],
    ['filed, and closed since', { deadline_on: '2027-01-20', state: 'w_toku', status: 'zlozone', call_state: 'zakończony' }, null, '', '10 dni', 'złożone'],
    ['submitted before its day', { deadline_on: '2027-01-20', effort_days: 10, start_by: '2027-01-06', state: 'w_toku', status: 'zlozone' }, null, '', '10 dni', 'złożone'],
    ['asked about, and passed meanwhile', { deadline_on: '2027-01-09', effort_days: 3, start_by: '2027-01-04', state: 'pytanie' }, 'zamkniete', '', 'minął', '9 sty'],
    ['continuous call', { call_state: 'stały', effort_days: 2 }, 'ciagly', '', 'ciągły', '2 dni pracy'],
    ['no date', {}, 'nieznany', '', 'nie podano', 'nakład nieznany'],
  ];
  it.each(cases)('%s', (_what, given, group, tone, deadline, start) => {
    const r = row(given);
    if (group) expect(groupOf(r, today)).toBe(group);
    expect(toneOf(r, today)).toBe(tone);
    expect(deadlineShort(r, today)).toBe(deadline);
    expect(startText(r, today)).toBe(start);
  });

  it('says that a call has not opened yet, and says nothing about one that has', () => {
    const opens = (given: Partial<ItemRow>) => openingText(row(given), today);
    expect(opens({ call_state: 'zapowiedziany', opens_on: '2027-02-01' })).toBe('nabór rusza 1 lut 2027');
    expect(opens({ call_state: 'zapowiedziany', opens_on: null })).toBe('nabór jeszcze nie ruszył');
    expect(opens({ call_state: 'zapowiedziany', opens_on: '2027-01-10' })).toBe('');
    expect(opens({ call_state: 'aktywny', opens_on: null })).toBe('');
  });

  it('knows what we took and have not filed in time', () => {
    const taken = { state: 'w_toku', status: 'przygotowanie' } as const;
    expect(overdue(row({ ...taken, deadline_on: '2027-01-09' }), today)).toBe(true);
    expect(overdue(row({ ...taken, deadline_on: '2027-03-01', call_state: 'zakończony' }), today)).toBe(true);
    expect(overdue(row({ ...taken, deadline_on: '2027-01-10', start_by: '2027-01-02' }), today)).toBe(false);
    expect(overdue(row({ ...taken, status: 'zlozone', deadline_on: '2027-01-09' }), today)).toBe(false);
    expect(overdue(row({ state: 'minal', deadline_on: '2027-01-09' }), today)).toBe(false);
  });

  it('knows what day it is in Warsaw', () => {
    expect(warsawToday(new Date('2026-12-30T23:30:00Z'))).toBe('2026-12-31');
    expect(warsawToday(new Date('2026-12-30T22:30:00Z'))).toBe('2026-12-30');
  });

  it('declines programmes', () => {
    expect([1, 2, 5, 12, 22, 25, 513].map(programmes))
      .toEqual(['1 program', '2 programy', '5 programów', '12 programów', '22 programy', '25 programów', '513 programów']);
  });

  it('declines days', () => {
    expect([0.5, 1, 1.5, 2, 25].map(workdays)).toEqual(['0,5 dnia', '1 dzień', '1,5 dnia', '2 dni', '25 dni']);
  });

  it('writes the deadline in full on the card', () => {
    const long = (given: Partial<ItemRow>) => deadlineLong(row(given), today);
    expect(long({ deadline_on: '2027-01-20', previous_deadline_on: '2027-01-05' })).toBe('20 sty 2027, za 10 dni (wcześniej 5 sty)');
    expect(long({ deadline_on: '2027-01-20', previous_deadline_on: '2026-12-05' })).toBe('20 sty 2027, za 10 dni (wcześniej 5 gru 2026)');
    expect(long({ deadline_on: '2027-01-20', previous_deadline_on: '2027-01-20' })).toBe('20 sty 2027, za 10 dni');
    expect(long({ deadline_on: '2027-01-10' })).toBe('10 sty 2027, dziś');
    expect(long({ deadline_on: '2027-01-09', state: 'minal' })).toBe('minął 9 sty 2027');
    expect(long({ call_state: 'stały' })).toBe('nabór ciągły');
    expect(long({ call_state: 'zakończony', state: 'minal' })).toBe('nabór zamknięty');
    expect(long({ call_state: 'zakończony', state: 'minal', deadline_on: '2027-03-01' })).toBe('nabór zamknięty');
    expect(long({})).toBe('nie podano');
    expect(long({ deadline_note: 'Wiosną, dzień poda operator.' })).toBe('nie podano');
  });

  it('writes the deadline in one cell of a table', () => {
    const cell = (given: Partial<ItemRow>) => deadlineCell(row(given), today);
    expect(cell({ deadline_on: '2027-02-24' })).toBe('24 lut, za 45 dni');
    expect(cell({ deadline_on: '2027-01-10' })).toBe('10 sty, dziś');
    expect(cell({ deadline_on: '2027-10-01' })).toBe('1 paź, za 264 dni');
    expect(cell({ deadline_on: '2027-12-31' }), 'without its year it would be a day of last month').toBe('31 gru 2027');
    expect(cell({ deadline_on: '2027-01-09' })).toBe('minął 9 sty');
    expect(cell({ deadline_on: '2026-12-20' })).toBe('minął 20 gru');
    expect(cell({ deadline_on: '2025-03-12' })).toBe('minął 12 mar 2025');
    expect(cell({ deadline_on: '2027-03-01', state: 'obserwujemy', call_state: 'zakończony' })).toBe('zamknięty');
    expect(cell({ call_state: 'stały' })).toBe('ciągły');
    expect(cell({ call_state: 'zakończony', state: 'minal', deadline_on: '2027-03-01' })).toBe('zamknięty');
    expect(cell({})).toBe('nie podano');
  });
});

describe('what the card lists', () => {
  it('splits a long text into sentences of their own', () => {
    expect(sentences('potrzebny partner; min. 3 lata działalności')).toEqual(['Potrzebny partner', 'Min. 3 lata działalności']);
    expect(sentences('Trzeba mieć spółkę, a tej nie ma. Rejestracja trwa min. Dwa miesiące.'))
      .toEqual(['Trzeba mieć spółkę, a tej nie ma', 'Rejestracja trwa min. Dwa miesiące']);
    expect(sentences(null)).toEqual([]);
  });

  it('names the empty fields first, then what else is missing, each once', () => {
    expect(gaps(row({
      missing_info: 'TRL, nakład, wkład', deadline_on: '2027-02-01', eligibility: 'firmy', state_aid_text: 'de minimis',
    }))).toEqual(['Kwota', 'Nakład pracy', 'Wkład własny', 'TRL']);
    expect(gaps(row())).toEqual(['Termin', 'Kwota', 'Nakład pracy', 'Wkład własny', 'Kto może', 'Rodzaj pomocy']);
  });

  it('trusts a filled field over an old note that it was missing', () => {
    const full = { deadline_on: '2027-02-01', value_text: 'do 40 tys. zł', effort_days: 3, contribution_text: '0 zł', eligibility: 'firmy', state_aid_text: 'brak' };
    expect(gaps(row({ ...full, missing_info: 'nakład, rodzaj pomocy, prawa IP, prawa IP' }))).toEqual(['Prawa IP']);
    expect(gaps(row(full))).toEqual([]);
  });

  it('keeps a comma inside a question when questions are separated by semicolons', () => {
    const full = { deadline_on: '2027-02-01', value_text: 'x', effort_days: 3, contribution_text: 'x', eligibility: 'x', state_aid_text: 'x' };
    expect(gaps(row({ ...full, missing_info: 'Ile pracy zajmie oferta, a ile umowa; Czy jest limit wieku' })))
      .toEqual(['Ile pracy zajmie oferta, a ile umowa', 'Czy jest limit wieku']);
  });

  it('does not miss a deadline in a continuous call, whatever the old note says', () => {
    expect(gaps(row({ call_state: 'stały', missing_info: 'prawa IP, termin, kwota' })))
      .toEqual(['Kwota', 'Nakład pracy', 'Wkład własny', 'Kto może', 'Rodzaj pomocy', 'Prawa IP']);
  });

  it('counts a field that only says it is not given as empty', () => {
    expect(gaps(row({ value_text: 'nie podano na stronie naboru' }))).toContain('Kwota');
    expect(gaps(row({ value_text: 'Nieznana', contribution_text: 'nie znaleziono', missing_info: 'wkład, kwota, TRL' })))
      .toEqual(['Termin', 'Kwota', 'Nakład pracy', 'Wkład własny', 'Kto może', 'Rodzaj pomocy', 'TRL']);
    expect(['Nie podano', 'nieznana', null, 'do 40 tys. zł'].map((value_text) => amount(row({ value_text }))))
      .toEqual(['kwota nieznana', 'kwota nieznana', 'kwota nieznana', 'do 40 tys. zł']);
  });

  it('joins only what is known about the organiser, the kind and the place', () => {
    expect(about(row({ operator: 'Fundacja Pomysł', kind: 'Grant B+R', country: 'Polska' }))).toBe('Fundacja Pomysł, grant B+R, Polska');
    expect(about(row({ kind: 'UE, konkurs', scope: 'globalny' }))).toBe('UE, konkurs, globalny');
    expect(about(row({ operator: 'Fundacja Pomysł', scope: 'nie podano' }))).toBe('Fundacja Pomysł');
    expect(about(row({ operator: 'Fundacja Pomysł', kind: 'B+R' }))).toBe('Fundacja Pomysł, B+R');
    expect(about(row())).toBe('');
  });

  it('names only the scores Claude gave', () => {
    expect(scores(row({ fit: 4, value_score: 5, chance: 3 }))).toEqual([['dopasowanie', 4], ['wartość', 5], ['szansa', 3]]);
    expect(scores(row({ fit: 4, chance: 3 }))).toEqual([['dopasowanie', 4], ['szansa', 3]]);
    expect(scores(row())).toEqual([]);
  });

  it('says where and when the facts were checked', () => {
    const checked = (verification: string | null, checked_on: string | null) => checkedText(row({ verification, checked_on }), today);
    expect(checked('sprawdzone u operatora', '2027-01-10')).toBe('u operatora, dziś');
    expect(checked('odczytane u operatora', '2027-01-09')).toBe('odczytane u operatora, wczoraj');
    expect(checked('źródło wtórne', '2026-12-20')).toBe('źródło wtórne, 20 gru');
    expect(checked(null, null)).toBe('');
  });

  it('names the state the way each list needs it', () => {
    expect(stateText(row({ state: 'obserwujemy', status: 'obserwuje', decided_at: null }))).toBe('Obserwujemy, wstępnie Claude');
    expect(stateText(row({ state: 'obserwujemy', status: 'obserwuje', decided_at: '2027-01-01T10:00:00Z' }))).toBe('Obserwujemy');
    expect(stateText(row({ state: 'nie_dla_nas', status: 'nie', reason: 'Inny region' }))).toBe('Nie dla nas, inny region');
    expect(stateText(row({ state: 'zakonczone', status: 'przyznane' }))).toBe('Przyznane');
    expect(stateText(row({ item_type: 'zgloszenie', state: 'zakonczone', status: 'wyjasnic' }))).toBe('Wynik nieznany');
    expect(stateText(row({ item_type: 'zgloszenie', state: 'w_toku', status: 'zlozone' }))).toBe('Złożone');
    expect(stateText(row({ state: 'w_toku', status: 'zlozone' }))).toBe('W toku');
  });
});

describe('the queue', () => {
  it('has the groups in order, and the programmes by start, then by score', () => {
    const rows = [
      row({ key: 'later', deadline_on: '2027-04-24', effort_days: 10, start_by: '2027-04-10' }),
      row({ key: 'unknown' }),
      row({ key: 'low', deadline_on: '2027-01-24', effort_days: 1, start_by: '2027-01-12', sort_score: 10 }),
      row({ key: 'high', deadline_on: '2027-01-30', effort_days: 1, start_by: '2027-01-12', sort_score: 20 }),
      row({ key: 'first', deadline_on: '2027-01-11' }),
      row({ key: 'constant', call_state: 'stały' }),
      row({ key: 'closed', deadline_on: '2027-01-12', call_state: 'zakończony' }),
      row({ key: 'decided', state: 'nie_dla_nas', deadline_on: '2027-01-11' }),
      row({ key: 'application', item_type: 'zgloszenie', state: 'ocena' }),
    ];
    expect(queue(rows, 'ocena', today).map((g) => [GROUP_PL[g.group], g.rows.map((r) => r.key)])).toEqual([
      ['Zacząć w ciągu tygodnia', ['first', 'high', 'low']],
      ['Później', ['later']],
      ['Nabór ciągły', ['constant']],
      ['Termin nieznany', ['unknown']],
      ['Już zamknięte', ['closed']],
    ]);
  });

  it('puts what has no date at the end', () => {
    expect([row({ key: 'a' }), row({ key: 'b', deadline_on: '2027-05-01' })].sort(byStart(today)).map((r) => r.key)).toEqual(['b', 'a']);
  });
});

describe('looking for a programme', () => {
  const rows = [
    row({ key: 'lodz', title: 'Łódzkie: opieka', operator: 'Region Centrum', kind: 'Grant' }),
    row({ key: 'cl', title: 'Opieka i energia', state: 'odrzucone_claude', kind: 'Grant' }),
    row({ key: 'run', title: 'Pilotaż', state: 'w_toku', kind: 'Pilotaż' }),
    row({ key: 'app', title: 'Wniosek', state: 'w_toku', item_type: 'zgloszenie', kind: 'Grant' }),
    row({ key: 'past', title: 'Wniosek sprzed roku', state: 'zakonczone', item_type: 'zgloszenie', kind: 'Grant' }),
    row({ key: 'task', title: 'Zadanie', state: null, item_type: 'zadanie' }),
  ];
  const keys = (text: string, state: Parameters<typeof find>[1]['state'] = '', kind = '') => find(rows, { text, state, kind }).map((r) => r.key);

  it('ignores Polish letters, case and punctuation, in the name and the organiser', () => {
    expect(keys('lodzkie OPIEKA')).toEqual(['lodz']);
    expect(keys('centrum łódzkie')).toEqual(['lodz']);
    expect(keys('  ')).toEqual(['lodz', 'run', 'app', 'past']);
    expect(keys('nic takiego')).toEqual([]);
  });

  it('names first what somebody still looks after, unless the whole name of another one has been typed', () => {
    const some = [row({ key: 'cl', title: 'Ulga IP', state: 'odrzucone_claude' }), row({ key: 'ours', title: 'Ulga na badania i rozwój' })];
    expect(similar(some, 'ulga').map((r) => r.key)).toEqual(['ours', 'cl']);
    expect(similar([...some, row({ key: 'more', title: 'Ulga na IP' })], 'ulga ip').map((r) => r.key)).toEqual(['cl', 'more']);
  });

  it('knows what somebody is about to add a second time, from its first letters to its whole name with more words around it', () => {
    const same = (text: string) => similar(rows, text).map((r) => r.key);
    expect(same('wn')).toEqual([]);
    expect(same('wnio')).toEqual(['app', 'past']);
    expect(same('Wniosek sprzed')).toEqual(['past']);
    expect(same('lodzkie  OPIE')).toEqual(['lodz']);
    expect(same('Konkurs „Łódzkie: opieka" 2027, edycja druga')).toEqual(['lodz']);
    expect(same('Pilotaż w innym mieście'), 'one word of a name is not a name').toEqual([]);
    expect(same('opieka')).toEqual(['lodz', 'cl']); // also what Claude turned down
    expect(same('zadanie')).toEqual([]);
  });

  it('leaves out only what Claude turned down, until asked for', () => {
    expect(keys('')).toEqual(['lodz', 'run', 'app', 'past']);
    expect(keys('', 'odrzucone_claude')).toEqual(['cl']);
    expect(keys('', 'w_toku')).toEqual(['run', 'app']);
    expect(keys('', 'zakonczone')).toEqual(['past']);
    expect(keys('', '', 'Pilotaż')).toEqual(['run']);
  });
});

it('counts as answered today what somebody decided about, not a later stage of what we took', () => {
  const now = '2027-01-10T09:00:00Z', at = { decided_at: now };
  const [watched, taken] = [row({ ...at, state: 'obserwujemy' }), row({ ...at, status: 'przygotowanie', state: 'w_toku' })];
  const others = [
    row({ ...at, status: 'zlozone', state: 'w_toku' }), row({ ...at, status: 'przyznane', state: 'zakonczone' }),
    row({ ...at, item_type: 'zgloszenie', status: 'przyznane', state: null }), row({ state: 'obserwujemy' }),
    row({ state: 'nie_dla_nas', decided_at: '2027-01-08T09:00:00Z' }),
  ];
  expect(answeredOn([watched, taken, ...others], '2027-01-10')).toEqual([watched, taken]);
});

describe('what somebody decided', () => {
  it('is said the same way in the history and in the message', () => {
    expect(decisionText('nie', 'Nie nasz temat')).toBe('Nie dla nas, nie nasz temat');
    expect(decisionText('wyjasnic', 'Czy jest limit?')).toBe('Pytanie do Claude: Czy jest limit?');
    expect(decisionText('przygotowanie', 'Jan')).toBe('Bierzemy, prowadzi Jan');
    expect(decisionText('przygotowanie', null)).toBe('Bierzemy');
    expect(decisionText('zgoda', null)).toBe('Proponuję wziąć');
    expect(decisionText('obserwuje', null)).toBe('Obserwujemy');
    expect(decisionText('odpuszczone', null)).toBe('Odpuszczamy');
    expect(decisionText('decyzja', null)).toBe('Wraca do oceny');
    expect(decisionText('zlozone', null)).toBe('Etap: złożone');
    expect(decisionText('przygotowanie', 'Jan', 'zlozone')).toBe('Etap: w przygotowaniu');
  });
});

describe('the full list', () => {
  it('starts with the nearest deadline; without a date comes next, and what is over last', () => {
    const rows = [
      row({ title: 'przyznane', state: 'zakonczone' }), row({ title: 'przyznane, termin przed nami', state: 'zakonczone', deadline_on: '2027-02-01' }),
      row({ title: 'dawno', deadline_on: '2026-06-01', state: 'minal' }), row({ title: 'zamknięty', state: 'minal' }),
      row({ title: 'bez daty' }), row({ title: 'wczoraj', deadline_on: '2027-01-09', state: 'nie_dla_nas' }),
      row({ title: 'później', deadline_on: '2027-03-01' }), row({ title: 'dziś', deadline_on: '2027-01-10' }),
    ];
    rows.push(row({ title: 'odwołany', deadline_on: '2027-01-15', state: 'obserwujemy', call_state: 'zakończony' }));
    expect(rows.sort(byDeadline(today)).map((r) => r.title)).toEqual(['dziś', 'później', 'bez daty', 'odwołany', 'zamknięty', 'wczoraj', 'dawno',
      'przyznane, termin przed nami', 'przyznane']);
  });

  it('knows a kind once, however it was typed', () => {
    const rows = [row({ kind: 'Konkurs' }), row({ kind: 'grant' }), row({ kind: 'konkurs' }), row({ kind: null }), row({ kind: 'Grant B+R' })];
    expect(kinds(rows, '')).toEqual(['Grant', 'Grant B+R', 'Konkurs']);
    expect(find(rows, { text: '', state: '', kind: 'Konkurs' })).toHaveLength(2);
  });

  it('offers only kinds the chosen state can show', () => {
    const rows = [row({ kind: 'grant' }), row({ item_type: 'zgloszenie', state: 'zakonczone', kind: 'zgłoszenie' }), row({ kind: 'pilotaż', state: 'odrzucone_claude' })];
    expect(kinds(rows, '')).toEqual(['Grant', 'Zgłoszenie']);
    expect(kinds(rows, 'zakonczone')).toEqual(['Zgłoszenie']);
  });
});
