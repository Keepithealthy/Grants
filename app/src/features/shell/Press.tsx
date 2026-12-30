import { useState } from 'react';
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
  /** Takes the focus when it comes up. */
  autoFocus?: boolean;
  children: string;
}

/** A button that decides something: one press is one answer, however quickly it is clicked and however long Enter is held. */
export function Press({ locked, onPress, shortcut, primary, pressed, off, autoFocus, children }: PressProps) {
  /** One that has come up under the pointer does not take the second half of the double click that brought it. */
  const [shown] = useState(() => performance.now());
  const press = (event: MouseEvent) => {
    if (!locked && (event.detail < 2 || event.timeStamp - shown > DOUBLE_CLICK_MS)) onPress();
  };
  return (
    <button type="button" className={primary ? 'button primary' : 'button'} aria-pressed={pressed} disabled={off} aria-keyshortcuts={shortcut}
            autoFocus={autoFocus} aria-disabled={locked || undefined} onClick={press}
            onKeyDown={(event) => { if (event.repeat) event.preventDefault(); }}>
      {children}{shortcut && <kbd aria-hidden="true">{shortcut.replace('Control+Enter', 'Ctrl ↵')}</kbd>}
    </button>
  );
}
