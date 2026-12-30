import { useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';

export interface Choice { value: string; label: string; disabled?: boolean }

interface ChoiceSelectProps {
  label: string;
  value: string;
  options: Choice[];
  /** Resolves when the new value has been saved and read back, or could not be. */
  onChoose: (value: string) => Promise<unknown>;
}

/** Keys that only pass a value on the way to another one. The rest open the list, where a choice is a choice. */
const PASSING = /^(Arrow|Page|Home$|End$|.$)/u;

/** A select that saves by itself: at once with a pointer, with the keyboard only on Enter or on leaving it. */
export function ChoiceSelect({ label, value, options, onChoose }: ChoiceSelectProps) {
  const [draft, setDraft] = useState<string | null>(null);
  const passing = useRef(false);
  const saving = useRef(false);

  function save(next: string | null) {
    if (saving.current) return;
    if (next === null || next === value) { setDraft(null); return; }
    saving.current = true;
    setDraft(next);
    void onChoose(next).finally(() => { saving.current = false; setDraft(null); });
  }

  function onKeyDown(event: KeyboardEvent) {
    if (event.key === 'Escape' && draft !== null) {
      event.preventDefault(); // here it takes the value back, it does not close the card
      event.stopPropagation();
      setDraft(null);
    } else if (event.key === 'Enter' && draft !== null) {
      event.preventDefault();
      save(draft);
    } else passing.current = PASSING.test(event.key) && event.key !== ' ' && !event.altKey;
  }

  return (
    <select aria-label={label} value={draft ?? value} onKeyDown={onKeyDown}
            onPointerDown={() => { passing.current = false; }}
            onBlur={() => save(draft)}
            onChange={(e) => {
              if (saving.current) return;
              if (passing.current) setDraft(e.target.value); else save(e.target.value);
            }}>
      {options.map((o) => <option key={o.value} value={o.value} disabled={o.disabled}>{o.label}</option>)}
    </select>
  );
}
