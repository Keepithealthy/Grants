import { useState } from 'react';

const STORED = 'zwiniete';
const read = () => (localStorage.getItem(STORED) ?? '').split('|');

/** The parts of a list that are folded away, by their names. The browser remembers them, for each list on its own. */
export function useFolded(list: string) {
  const [folded, setFolded] = useState(read);
  const isFolded = (part: string) => folded.includes(`${list}/${part}`);
  function turn(part: string) {
    const next = isFolded(part) ? folded.filter((f) => f !== `${list}/${part}`) : [...folded, `${list}/${part}`];
    localStorage.setItem(STORED, next.join('|'));
    setFolded(next);
  }
  return { isFolded, turn };
}
