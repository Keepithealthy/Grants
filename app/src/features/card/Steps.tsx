import type { ReactNode } from 'react';
import { DownIcon, UpIcon } from '../shell/icons';

interface StepsProps {
  /** The place in the list, from zero; below zero when the programme has just left it. */
  at: number;
  of: number;
  previous?: string;
  next?: string;
  /** The arrows do the same. Not where the card lies over a list: there they scroll it. */
  arrows?: boolean;
  onStep: (key: string) => void;
}

/** One programme after another, in the order of the list they come from. */
export function Steps({ at, of, previous, next, arrows, onStep }: StepsProps) {
  const step = (key: string | undefined, letter: string, arrow: string, name: string, icon: ReactNode) => (
    <button type="button" className="icon-button" title={`${name} (${letter})`} aria-keyshortcuts={arrows ? `${letter} ${arrow}` : letter} disabled={!key}
            onClick={() => { if (key) onStep(key); }}>
      {icon}<span className="vh">{name} program</span>
    </button>
  );
  return (
    <nav className="steps" aria-label="Po kolei">
      {at >= 0 && <span className="meta">{at + 1} z {of}</span>}
      {step(previous, 'K', 'ArrowUp', 'Poprzedni', <UpIcon />)}
      {step(next, 'J', 'ArrowDown', 'Następny', <DownIcon />)}
    </nav>
  );
}
