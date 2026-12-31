import { useEffect, useRef } from 'react';
import type { ReactNode } from 'react';
import { useDeciding } from '../../data/deciding';
import { focusCard, focusRow } from '../../lib/focus';
import { closeCard } from '../../lib/route';
import type { Go } from '../../lib/route';
import { useWide } from '../../lib/useWide';
import { BackIcon } from '../shell/icons';
import { ToastSlot } from '../shell/Toast';

interface CardPanelProps {
  programme: string;
  /** Its name, for the bar once the heading has scrolled away. */
  title: string | undefined;
  go: Go;
  steps?: ReactNode;
  children: ReactNode;
}

/** The card over the screen. Closing it leads back to the programme's place in the list. */
export function CardPanel({ programme, title, go, steps, children }: CardPanelProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const shown = useRef(programme);
  const { pending } = useDeciding();
  const wide = useWide();
  useEffect(() => { shown.current = programme; }, [programme]);

  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal();
    focusCard();
    return () => focusRow(shown.current);
  }, []);

  // Escape closes a dialog by itself, so both ways out meet in `onClose`. A press beside the card is on the dialog itself.
  return (
    <dialog ref={dialog} className="panel" aria-label="Karta programu" onClose={() => closeCard(go)}
            onClick={(e) => { if (e.target === dialog.current) dialog.current?.close(); }}>
      <div className="panel-bar">
        <button type="button" className="link" onClick={() => dialog.current?.close()}><BackIcon />Wróć</button>
        <span className="named ellipsis" aria-hidden="true">{title}</span>
        {/* On a phone it has a row of its own and stays there, as beside the queue: were it to go, the card would jump up. */}
        <ToastSlot place={wide ? 'panel' : 'queue'} waits={!wide && pending} />
        {pending && <span className="meta slow">Zapisuję…</span>}
        {steps}
      </div>
      <article key={programme} className="card" aria-label="Karta programu">{children}</article>
    </dialog>
  );
}
