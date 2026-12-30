import { useRef, useState } from 'react';
import type { MouseEvent } from 'react';
import { DOUBLE_CLICK_MS } from '../../lib/focus';

export interface PressProps {
  /** Not now: what was pressed before is still being saved. The button keeps the focus and takes no press. */
  locked: boolean;
  onPress: () => void;
  shortcut?: string;
  primary?: boolean;
  pressed?: boolean;
  off?: boolean;
  /** Decides at one press about something that comes up by itself: waits until that can have been seen. */
  careful?: boolean;
  /** Takes the focus when it comes up. */
  autoFocus?: boolean;
  children: string;
}

/** A button that decides something: one press is one answer, however quickly it is clicked and however long Enter is held. */
export function Press({ locked, onPress, shortcut, primary, pressed, off, careful, autoFocus, children }: PressProps) {
  const [shown] = useState(() => performance.now());
  const last = useRef<number | null>(null);
  /** The second half of a double click is not a press of its own, neither here nor where the first has brought up a button. */
  const press = (event: MouseEvent) => {
    const soon = event.timeStamp - (last.current ?? shown) < DOUBLE_CLICK_MS;
    if (locked || (soon && (careful || event.detail > 1))) return;
    last.current = event.timeStamp;
    onPress();
  };
  return (
    <button type="button" className={primary ? 'button primary' : 'button'} aria-pressed={pressed} disabled={off} aria-keyshortcuts={shortcut}
            autoFocus={autoFocus} aria-disabled={locked || undefined} onClick={press}
            onKeyDown={(event) => { if (event.repeat) event.preventDefault(); }}>
      {children}{shortcut && <kbd aria-hidden="true">{shortcut.replace('Control+Enter', 'Ctrl ↵')}</kbd>}
    </button>
  );
}
