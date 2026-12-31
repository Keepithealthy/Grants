import { Fragment, useState } from 'react';
import { useDeciding } from '../../data/deciding';
import type { Extra } from '../../data/deciding';
import type { ItemRow, State } from '../../lib/contract';
import { goneOn, keepFocus } from '../../lib/focus';
import { decisionText, inline, programmes } from '../../lib/queue';
import { AS_CLAUDE, REASONS } from '../card/DecisionBar';
import { Press } from '../shell/Press';
import { ToastSlot } from '../shell/Toast';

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
  /** What was pressed for so many that it has to be pressed twice. Once `closed`, the focus is back where it was pressed. */
  const [asked, setAsked] = useState<{ to: To; extra?: Extra; closed?: boolean } | null>(null);

  async function save(to: To, extra?: Extra) {
    const elsewhere = goneOn();
    // Once saved they are not ticked any more by themselves, and are again as soon as Cofnij has brought them back.
    if (!await decide(ticked, to, extra)) setAsked(elsewhere() ? null : { to, extra, closed: true });
  }
  const button = (text: string, to: To, extra?: Extra, off = false) => (
    <Press locked={pending} off={off} autoFocus={asked?.to === to}
           onPress={() => { if (ticked.length > MANY) setAsked({ to, extra }); else void save(to, extra); }}>{text}</Press>
  );

  // Two sets of buttons with keys of their own: what was pressed in one must not turn into something else in the other.
  return (
    <section className="bulk" aria-label="Zaznaczone programy" aria-busy={pending || undefined}>
      <ToastSlot place="bar" />
      {asked && !asked.closed ? (
        <Fragment key="question">
          <b>{programmes(ticked.length)}: {inline(decisionText(asked.to, asked.extra?.reason ?? null))}?</b>
          <Press primary autoFocus locked={pending} onPress={() => void save(asked.to, asked.extra)}>{pending ? 'Zapisuję…' : 'Tak, zapisz'}</Press>
          <Press locked={pending} onPress={() => setAsked({ ...asked, closed: true })}>Anuluj</Press>
        </Fragment>
      ) : (
        <Fragment key="choices">
          <b>Zaznaczone: {ticked.length}{hidden > 0 && <span className="hidden-too">, poza listą: {hidden}</span>}</b>
          <button type="button" className="link" onClick={() => { onClear(); keepFocus(); }}>Odznacz</button>
          {state === 'odrzucone_claude' ? <>
            {button('Przywróć do oceny', 'decyzja')}
            {button('Potwierdź', 'nie', { reason: AS_CLAUDE })}
          </> : <>
            {button('Obserwujemy', 'obserwuje')}
            <span className="pair" title={reason ? undefined : 'Najpierw wybierz powód'}>
              <select aria-label="Powód" value={reason} onChange={(e) => setReason(e.target.value)}>
                <option value="" disabled>Wybierz powód</option>
                {REASONS.map((r) => <option key={r}>{r}</option>)}
              </select>
              {button('Nie dla nas', 'nie', { reason }, !reason)}
            </span>
          </>}
        </Fragment>
      )}
    </section>
  );
}
