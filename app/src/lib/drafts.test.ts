import { act, renderHook } from '@testing-library/react';
import { beforeEach, expect, it } from 'vitest';
import { clearDrafts, useDraft } from './drafts';

beforeEach(clearDrafts);
const open = (id: string, initial = '') => renderHook(() => useDraft(id, initial));

it('keeps half-typed text when its field disappears and comes back', () => {
  const field = open('question A', 'Kwota');
  expect(field.result.current[0]).toBe('Kwota');
  act(() => field.result.current[1]('Czy jest limit'));
  field.unmount();
  expect(open('question A', 'Kwota').result.current[0]).toBe('Czy jest limit');
  expect(open('question B', 'Kwota').result.current[0]).toBe('Kwota');
});

it('keeps what was typed while the earlier text was being saved', () => {
  const field = open('opinion C');
  act(() => field.result.current[1]('Pasuje'));
  const saved = field.result.current[2];
  act(() => field.result.current[1]('Pasuje, ale drogo'));
  act(() => saved('Pasuje'));
  expect(field.result.current[0]).toBe('Pasuje, ale drogo');
});

it('starts over once the text has been saved', () => {
  const field = open('opinion A');
  act(() => field.result.current[1]('Pasuje'));
  act(() => field.result.current[2]());
  expect(field.result.current[0]).toBe('');
  field.unmount();
  expect(open('opinion A').result.current[0]).toBe('');
});
