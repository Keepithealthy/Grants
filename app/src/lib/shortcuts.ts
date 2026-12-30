/**
 * Keys that press what is on the screen. Every key is written on its button (`aria-keyshortcuts`), so what a screen reader
 * announces, what `<kbd>` shows and what the key does cannot drift apart.
 */
import { useEffect, useState } from 'react';

const STORED = 'skroty';
const WRITING = 'input:not([type="checkbox"]), textarea, select';

function press(event: KeyboardEvent) {
  const { target, key, repeat, altKey } = event;
  if (repeat || altKey || (target instanceof Element && target.closest(WRITING))) return;
  const name = (event.ctrlKey || event.metaKey ? 'Control+' : '') + (key.length === 1 ? key.toUpperCase() : key);
  const top = [...document.querySelectorAll('dialog[open]')].at(-1) ?? document;
  const found = [...top.querySelectorAll<HTMLElement>('[aria-keyshortcuts]')].findLast((e) => e.getAttribute('aria-keyshortcuts') === name);
  if (!found) return;
  event.preventDefault();
  if (found.matches(WRITING)) found.focus();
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
