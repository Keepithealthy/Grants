import { useState } from 'react';
import type { ReactNode } from 'react';
import { useDeciding } from '../../data/deciding';
import type { Extra } from '../../data/deciding';
import type { DecideTo, ItemRow, State } from '../../lib/contract';
import { AS_CLAUDE, REASONS } from '../card/DecisionBar';

interface BulkBarProps {
  ticked: ItemRow[];
  state: State | '';
  onClear: () => void;
}

/** One decision for everything ticked. */
export function BulkBar({ ticked, state, onClear }: BulkBarProps) {
  const { decide, pending } = useDeciding();
  const [reason, setReason] = useState(REASONS[0]);

  async function all(to: DecideTo, extra?: Extra) {
    if (pending) return;
    if (await decide(ticked, to, extra)) onClear();
  }
  const button = (text: string, to: DecideTo, extra?: Extra): ReactNode => (
    <button type="button" className="b" aria-disabled={pending || undefined} onClick={() => void all(to, extra)}>{text}</button>
  );

  return (
    <section className="bulk" aria-label="Zaznaczone programy" aria-busy={pending || undefined}>
      <span>Zaznaczone: {ticked.length}</span>
      {state === 'odrzucone_claude' ? <>
        {button('Przywróć do oceny', 'decyzja')}
        {button('Potwierdź', 'nie', { reason: AS_CLAUDE })}
      </> : <>
        <select aria-label="Powód" value={reason} onChange={(e) => setReason(e.target.value)}>
          {REASONS.map((r) => <option key={r}>{r}</option>)}
        </select>
        {button('Nie dla nas', 'nie', { reason })}
        {button('Obserwujemy', 'obserwuje')}
      </>}
      <button type="button" className="a" onClick={onClear}>Odznacz</button>
    </section>
  );
}
