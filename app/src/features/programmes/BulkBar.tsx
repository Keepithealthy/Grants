import { useEffect, useRef, useState } from 'react';
import type { MouseEvent } from 'react';
import { useDeciding } from '../../data/deciding';
import type { Extra } from '../../data/deciding';
import type { ItemRow, State } from '../../lib/contract';
import { decisionText, inline, programmes } from '../../lib/queue';
import { AS_CLAUDE, REASONS } from '../card/DecisionBar';

/** More than anybody looks over again after one press too many. */
const MANY = 20;
/** What can be said about many at once: everything else needs a person, a question or the owner. */
type To = 'obserwuje' | 'nie' | 'decyzja';

interface BulkBarProps {
  ticked: ItemRow[];
  /** How many of them the search has taken off the screen. */
  hidden: number;
  state: State | '';
  onClear: () => void;
}

/** One decision for everything ticked. */
export function BulkBar({ ticked, hidden, state, onClear }: BulkBarProps) {
  const { decide, pending } = useDeciding();
  const [reason, setReason] = useState('');
  /** What was pressed for so many that it has to be pressed twice. */
  const [asked, setAsked] = useState<{ to: To; extra?: Extra } | null>(null);
  const sure = useRef<HTMLButtonElement>(null);
  useEffect(() => { if (asked) sure.current?.focus(); }, [asked]);

  async function save(to: To, extra?: Extra) {
    if (pending) return;
    if (await decide(ticked, to, extra)) onClear();
    setAsked(null);
  }
  const button = (text: string, to: To, extra?: Extra, off = false) => (
    <button type="button" className="button" disabled={off} aria-disabled={pending || undefined}
            onClick={() => { if (ticked.length > MANY) setAsked({ to, extra }); else void save(to, extra); }}>{text}</button>
  );

  return (
    <section className="bulk" aria-label="Zaznaczone programy" aria-busy={pending || undefined}>
      {asked ? <>
        <b>{programmes(ticked.length)}: {inline(decisionText(asked.to, asked.extra?.reason ?? null))}?</b>
        {/* The second half of a double click is not an answer. */}
        <button type="button" className="button primary" ref={sure} aria-disabled={pending || undefined}
                onClick={(e: MouseEvent) => { if (e.detail < 2) void save(asked.to, asked.extra); }}>{pending ? 'Zapisuję…' : 'Tak, zapisz'}</button>
        <button type="button" className="button" onClick={() => setAsked(null)}>Anuluj</button>
      </> : <>
        <b>Zaznaczone: {ticked.length}{hidden > 0 && <span className="hidden-too">, poza listą: {hidden}</span>}</b>
        <button type="button" className="link" onClick={onClear}>Odznacz</button>
        {state === 'odrzucone_claude' ? <>
          {button('Przywróć do oceny', 'decyzja')}
          {button('Potwierdź', 'nie', { reason: AS_CLAUDE })}
        </> : <>
          {button('Obserwujemy', 'obserwuje')}
          <span className="pair">
            <select aria-label="Powód" value={reason} onChange={(e) => setReason(e.target.value)}>
              <option value="" disabled>Wybierz powód</option>
              {REASONS.map((r) => <option key={r}>{r}</option>)}
            </select>
            {button('Nie dla nas', 'nie', { reason }, !reason)}
          </span>
        </>}
      </>}
    </section>
  );
}
