import { describe, expect, it } from 'vitest';
import { daysBetween, fold, formatDay, formatDayYear, parseDate } from './view';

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

describe('search', () => {
  it('ignores diacritics and letter case', () => {
    expect(fold('Złożone')).toBe('zlozone');
    expect(fold('ŁÓDZKIE')).toBe('lodzkie');
  });
});
