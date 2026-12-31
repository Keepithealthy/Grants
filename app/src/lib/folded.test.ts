import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { useFolded } from './folded';

afterEach(() => { cleanup(); localStorage.clear(); });

it('remembers what was folded away, for each list on its own', () => {
  const open = (list: string) => renderHook(() => useFolded(list)).result;
  const deadlines = open('terminy');
  const isFolded = (part: string) => deadlines.current.isFolded(part), turn = (part: string) => act(() => deadlines.current.turn(part));
  expect(isFolded('Złożone, czekamy na wynik')).toBe(false);
  turn('Złożone, czekamy na wynik');
  turn('Po terminie');
  expect(isFolded('Złożone, czekamy na wynik')).toBe(true);
  expect(isFolded('W toku')).toBe(false);
  turn('Po terminie');
  expect(isFolded('Po terminie')).toBe(false);
  expect(open('terminy').current.isFolded('Złożone, czekamy na wynik'), 'opened again').toBe(true);
  expect(open('w toku').current.isFolded('Złożone, czekamy na wynik'), 'another list').toBe(false);
});
