/**
 * Keys that press what is on the screen. Every key is written on its button (`aria-keyshortcuts`), so what a screen reader
 * announces, what `<kbd>` shows and what the key does cannot drift apart.
 */
import { useEffect, useState } from 'react';
import { focusField } from './focus';

const STORED = 'skroty';
const WRITING = 'input:not([type="checkbox"]), textarea, select';

/** What can be reached: the window that opened last, or the page. */
const reach = () => [...document.querySelectorAll('dialog[open]')].at(-1) ?? document;

function press(event: KeyboardEvent) {
  const { target, key, repeat, altKey } = event;
  // Held down, an arrow goes on and on; a letter is one answer.
  if (event.defaultPrevented || altKey || (repeat && !key.startsWith('Arrow'))) return;
  if (target instanceof Element && target.closest(WRITING)) return;
  const name = (event.ctrlKey || event.metaKey ? 'Control+' : '') + (key.length === 1 ? key.toUpperCase() : key);
  const found = [...reach().querySelectorAll<HTMLElement>('[aria-keyshortcuts]')]
    .findLast((e) => e.getAttribute('aria-keyshortcuts')?.split(' ').includes(name));
  if (!found || found.matches(':disabled')) return;
  event.preventDefault();
  if (found instanceof HTMLInputElement) focusField(found);
  else found.click();
}

/** Whether keys work, and a way to turn them off: dictation software types letters nobody has pressed. */
export function useShortcuts(): [boolean, (on: boolean) => void] {
  const [on, setOn] = useState(() => localStorage.getItem(STORED) !== 'nie');
  useEffect(() => {
    document.documentElement.toggleAttribute('data-no-keys', !on);
    if (!on) return;
    document.addEventListener('keydown', press);
    return () => document.removeEventListener('keydown', press);
  }, [on]);
  return [on, (next) => { localStorage.setItem(STORED, next ? 'tak' : 'nie'); setOn(next); }];
}

/** While an answer is begun in the open card, Escape takes that back, and only the next one closes the card or leaves it. */
export function useBack(back: (() => void) | null) {
  useEffect(() => {
    if (!back) return;
    const step = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || !reach().querySelector('.dock')) return;
      event.preventDefault();
      event.stopPropagation();
      back();
    };
    document.addEventListener('keydown', step, true);
    return () => document.removeEventListener('keydown', step, true);
  }, [back]);
}
