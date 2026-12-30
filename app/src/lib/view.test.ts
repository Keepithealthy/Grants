import { describe, expect, it } from 'vitest';
import type { ItemRow, Status } from './contract';
import {
  EMPTY_FILTERS, applyFilters, countByStatus, daysLeftLabel, fold, formatDay, groupByMonth,
  matchesText, monthLabel, ownersOf, parseDate, stepsDone, todayIso, urgency,
} from './view';

function item(over: Partial<ItemRow> = {}): ItemRow {
  return {
    key: 'OPP-0001-K', item_type: 'program', title: 'Nabór', operator: null, kind: null, scope: null,
    country: null, call_state: null, opens_on: null, deadline_on: null, deadline_note: null, value_text: null,
    contribution_text: null, state_aid_text: null, eligibility: null, trl_text: null, consortium_text: null,
    obligations_text: null, missing_info: null, url: null, doc_url: null, verification: null, checked_on: null,
    applies_to: null, sort_score: null, fit: null, effort: null, chance: null, assessment: null, why: null,
    blocker: null, application_note: null, status: null, priority: null, working_deadline: null, next_step: null,
    next_step_due: null, owner: null, owner_before: null, note: null, folder_url: null, reason: null,
    submitted_on: null, pinned: false, reviewed_at: null, handed_over_at: null, handover_text: null,
    added_by_hand: false, changed_at: null, related_key: null, steps: {}, links: [],
    ...over,
  };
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
    expect(formatDay(null)).toBe('');
  });

  it('says how much time is left in words', () => {
    expect(daysLeftLabel('2027-01-20', '2027-01-20')).toBe('dziś');
    expect(daysLeftLabel('2027-01-21', '2027-01-20')).toBe('jutro');
    expect(daysLeftLabel('2027-02-01', '2027-01-20')).toBe('za 12 dni');
    expect(daysLeftLabel('2027-01-10', '2027-01-20')).toBe('10 dni temu');
    expect(daysLeftLabel(null, '2027-01-20')).toBe('');
  });

  it('grades a deadline by how close it is', () => {
    expect(urgency('2027-01-19', '2027-01-20')).toBe('minal');
    expect(urgency('2027-01-30', '2027-01-20')).toBe('pilne');
    expect(urgency('2027-02-20', '2027-01-20')).toBe('blisko');
    expect(urgency('2027-06-20', '2027-01-20')).toBe('daleko');
    expect(urgency(null, '2027-01-20')).toBeNull();
  });

  it('builds today as an ISO day', () => {
    expect(todayIso(new Date(2027, 0, 5))).toBe('2027-01-05');
  });
});

describe('grouping by closing month', () => {
  it('puts the earliest month first and the undated rows last', () => {
    const groups = groupByMonth([
      item({ key: 'C', deadline_on: null }),
      item({ key: 'B', deadline_on: '2027-03-02' }),
      item({ key: 'A', deadline_on: '2027-01-20' }),
    ]);
    expect(groups.map((g) => g.key)).toEqual(['2027-01', '2027-03', 'bez']);
    expect(groups.map((g) => g.label)).toEqual(['styczeń 2027', 'marzec 2027', 'bez terminu']);
  });

  it('sorts inside a month by date, then priority, then key', () => {
    const groups = groupByMonth([
      item({ key: 'Z', deadline_on: '2027-01-20', priority: 'P3' }),
      item({ key: 'A', deadline_on: '2027-01-20', priority: 'P0' }),
      item({ key: 'M', deadline_on: '2027-01-05' }),
    ]);
    expect(groups[0]?.items.map((i) => i.key)).toEqual(['M', 'A', 'Z']);
  });

  it('names a month in Polish', () => {
    expect(monthLabel('2027-11')).toBe('listopad 2027');
    expect(monthLabel('bez')).toBe('bez terminu');
  });
});

describe('search', () => {
  it('ignores diacritics and letter case in both directions', () => {
    expect(fold('Złożone')).toBe('zlozone');
    const row = item({ title: 'Wsparcie małych firm' });
    expect(matchesText(row, 'malych')).toBe(true);
    expect(matchesText(row, 'MAŁYCH')).toBe(true);
    expect(matchesText(row, 'duzych')).toBe(false);
  });

  it('needs every word, in any order and any field', () => {
    const row = item({ title: 'Fundusze norweskie', operator: 'NCBR', note: 'konsorcjum z uczelnią' });
    expect(matchesText(row, 'norweskie ncbr')).toBe(true);
    expect(matchesText(row, 'ncbr konsorcjum')).toBe(true);
    expect(matchesText(row, 'ncbr brakujace')).toBe(false);
  });

  it('matches everything when nothing is typed', () => {
    expect(matchesText(item(), '   ')).toBe(true);
  });
});

describe('filters', () => {
  const rows = [
    item({ key: 'A', item_type: 'program', status: 'decyzja', priority: 'P0', deadline_on: '2027-01-20', owner: 'Julia' }),
    item({ key: 'B', item_type: 'zadanie', status: 'otwarte', priority: 'P2', deadline_on: null, owner: 'Jakub' }),
    item({ key: 'C', item_type: 'program', status: 'nie', priority: 'P4', deadline_on: '2027-02-01' }),
  ];

  it('hides what was dropped unless asked otherwise', () => {
    expect(applyFilters(rows, EMPTY_FILTERS).map((i) => i.key)).toEqual(['A', 'B']);
    expect(applyFilters(rows, { ...EMPTY_FILTERS, hideDropped: false }).map((i) => i.key)).toEqual(['A', 'B', 'C']);
  });

  it('narrows by type, status, priority and person', () => {
    expect(applyFilters(rows, { ...EMPTY_FILTERS, types: ['zadanie'] }).map((i) => i.key)).toEqual(['B']);
    expect(applyFilters(rows, { ...EMPTY_FILTERS, statuses: ['decyzja'] }).map((i) => i.key)).toEqual(['A']);
    expect(applyFilters(rows, { ...EMPTY_FILTERS, priorities: ['P2'] }).map((i) => i.key)).toEqual(['B']);
    expect(applyFilters(rows, { ...EMPTY_FILTERS, owner: 'Julia' }).map((i) => i.key)).toEqual(['A']);
  });

  it('can keep only rows that actually close on a date', () => {
    expect(applyFilters(rows, { ...EMPTY_FILTERS, withDeadlineOnly: true }).map((i) => i.key)).toEqual(['A']);
  });

  it('combines filters instead of choosing between them', () => {
    const f = { ...EMPTY_FILTERS, types: ['program' as const], priorities: ['P0' as const], text: 'nabór' };
    expect(applyFilters(rows, f).map((i) => i.key)).toEqual(['A']);
  });
});

describe('counting and people', () => {
  it('counts rows per status and skips rows without one', () => {
    const counts = countByStatus([item({ status: 'decyzja' }), item({ status: 'decyzja' }), item({ status: null })]);
    expect(counts.get('decyzja' as Status)).toBe(2);
    expect(counts.size).toBe(1);
  });

  it('lists the people actually on rows, once each, in Polish order', () => {
    expect(ownersOf([item({ owner: 'Łukasz' }), item({ owner: 'Ala' }), item({ owner: 'Łukasz' }), item({ owner: null })]))
      .toEqual(['Ala', 'Łukasz']);
  });

  it('counts the steps that are done', () => {
    expect(stepsDone(item({ steps: { regulamin: true, warunki: true, budzet: false } }))).toBe(2);
    expect(stepsDone(item({ steps: {} }))).toBe(0);
  });
});
