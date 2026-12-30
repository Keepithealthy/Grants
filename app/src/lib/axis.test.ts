import { describe, expect, it } from 'vitest';
import { bar, lead, months } from './axis';
import type { ItemRow } from './contract';

const today = '2027-01-10';
const row = (deadline_on: string | null, start_by: string | null, status = 'decyzja', call_state = 'aktywny') =>
  ({ deadline_on, start_by, status, call_state }) as ItemRow;

describe('the next ninety days', () => {
  it('runs from the day work must start to the deadline', () => {
    expect(bar(row('2027-02-24', '2027-02-10'), today)).toEqual({ from: 34.4, to: 50 });
    expect(bar(row('2027-04-10', '2027-04-01'), today)).toEqual({ from: 90, to: 100 });
  });

  it('starts today when it should have started before, and has no length without an effort', () => {
    expect(bar(row('2027-02-24', '2027-01-02'), today)).toEqual({ from: 0, to: 50 });
    expect(bar(row('2027-02-24', null), today)).toEqual({ from: 50, to: 50 });
  });

  it('has nothing left to prepare once it has been filed', () => {
    expect(bar(row('2027-02-24', '2027-02-10', 'zlozone'), today)).toEqual({ from: 50, to: 50 });
  });

  it('has nothing left to prepare once the operator has closed the call', () => {
    expect(bar(row('2027-02-24', '2027-02-10', 'przygotowanie', 'zakończony'), today)).toEqual({ from: 50, to: 50 });
  });

  it('leaves out what has passed, what is further away and what has no date', () => {
    expect(bar(row('2027-01-09', null), today)).toBeNull();
    expect(bar(row('2027-04-11', null), today)).toBeNull();
    expect(bar(row(null, null), today)).toBeNull();
    expect(bar(row('2027-01-10', null), today)).toEqual({ from: 0, to: 0 });
  });

  it('marks the first day of each month', () => {
    expect(months(today)).toEqual([
      { at: 24.4, label: 'luty', before: false }, { at: 55.6, label: 'marzec', before: false }, { at: 90, label: 'kwiecień', before: true }]);
  });

  it('writes the last name before its line when there is no room after it', () => {
    expect(months('2027-01-02').at(-1)).toEqual({ at: 98.9, label: 'kwiecień', before: true });
  });
});

describe('the way from today to one deadline', () => {
  it('says how much of it is left before the work has to start', () => {
    expect(lead(row('2027-01-20', '2027-01-15'), today)).toBe(50);
    expect(lead(row('2027-09-17', '2027-08-23'), today)).toBe(90);
  });

  it('is all work when it should have started before, or when it ends today', () => {
    expect(lead(row('2027-02-24', '2027-01-02'), today)).toBe(0);
    expect(lead(row('2027-01-10', '2027-01-10'), today)).toBe(0);
  });

  it('has only its end when nobody knows how much work it is', () => {
    expect(lead(row('2027-01-20', null), today)).toBe(100);
  });

  it('is nothing to draw without a deadline ahead, or once it is filed or closed', () => {
    expect(lead(row(null, null), today)).toBeNull();
    expect(lead(row('2027-01-09', '2027-01-02'), today)).toBeNull();
    expect(lead(row('2027-02-24', '2027-02-10', 'zlozone'), today)).toBeNull();
    expect(lead(row('2027-02-24', '2027-02-10', 'decyzja', 'zakończony'), today)).toBeNull();
  });
});
