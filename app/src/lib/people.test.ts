import { describe, expect, it } from 'vitest';
import type { AccessRow } from './contract';
import { changeText, passwordProblem, projectNames, standing, unseenText } from './people';

const TODAY = '2026-12-31';
const person = (given: Partial<AccessRow>): AccessRow =>
  ({ id: 'p1', name: 'Anna Nowak', email: 'anna@przyklad.test', role: 'member', projects: ['kih'], seen_on: null, link_until: null, leads_unseen: 0, ...given });

describe('what stands under a name', () => {
  it.each<[string, Partial<AccessRow>, [string, string?]]>([
    ['has been here today', { seen_on: TODAY }, ['ostatnio dziś', 'nowe hasło']],
    ['has been here some time ago', { seen_on: '2026-12-20' }, ['ostatnio 20 gru', 'nowe hasło']],
    ['has forgotten the password', { seen_on: '2026-12-20', link_until: '2027-01-07' }, ['link do nowego hasła ważny do 7 sty', 'nowy link']],
    ['has not used the invitation yet', { link_until: '2027-01-07' }, ['zaproszenie ważne do 7 sty', 'nowy link']],
    ['has not come in, although the link has been used or has run out', {}, ['link już nie działa', 'nowy link']],
    ['sees nothing, so there is nothing to come in for', { projects: [], seen_on: TODAY, link_until: '2027-01-07' }, ['bez dostępu']],
  ])('who %s', (_, given, says) => {
    expect(standing(person(given), TODAY)).toEqual(says);
  });
});

it('what came of a tick names the project in its right form', () => {
  expect(changeText('senior', true)).toBe('widzi teraz Projekt senioralny');
  expect(changeText('senior', false)).toBe('nie widzi już Projektu senioralnego');
  expect(changeText('kih', false)).toBe('nie widzi już KIH i Dr Kiwi');
});

it('what is left without anybody to look after it is counted in the right form', () => {
  expect(unseenText(1)).toBe('Prowadzi 1 program, którego nie widzi. Wskaż kogoś innego w „W toku”.');
  expect(unseenText(4)).toBe('Prowadzi 4 programy, których nie widzi. Wskaż kogoś innego w „W toku”.');
  expect(unseenText(12)).toBe('Prowadzi 12 programów, których nie widzi. Wskaż kogoś innego w „W toku”.');
});

it('names projects in the order of the app', () => {
  expect(projectNames(['senior', 'kih'])).toBe('KIH i Dr Kiwi, Projekt senioralny');
});

describe('a password', () => {
  it('has at least twelve characters', () => {
    expect(passwordProblem('')).toBe('Hasło musi mieć co najmniej 12 znaków.');
    expect(passwordProblem('jedenaście1')).toBe('Hasło musi mieć co najmniej 12 znaków. Teraz ma 11.');
    expect(passwordProblem('żółta-łódka1')).toBeNull();
  });

  it('is not longer than what the account service reads', () => {
    expect(passwordProblem('a'.repeat(72))).toBeNull();
    expect(passwordProblem('a'.repeat(73))).toBe('To hasło jest za długie. Skróć je.');
    expect(passwordProblem('ż'.repeat(37))).toBe('To hasło jest za długie. Skróć je.');
  });
});
