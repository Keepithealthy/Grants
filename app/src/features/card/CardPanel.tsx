import { useEffect, useRef } from 'react';
import type { ReactNode } from 'react';
import { useDeciding } from '../../data/deciding';
import { focusCard, focusRow } from '../../lib/focus';
import { closeCard } from '../../lib/route';
import type { Go } from '../../lib/route';
import { BackIcon } from '../shell/icons';
import { ToastSlot } from '../shell/Toast';

interface CardPanelProps {
  programme: string;
  /** Its name, for the bar once the heading has scrolled away. */
  title: string | undefined;
  go: Go;
  steps?: ReactNode;
  /** One programme after another is decided here: what is said about the last one must not stand among the answers to the next. */
  queue?: boolean;
  children: ReactNode;
}

/** The card over the screen. Closing it leads back to the programme's place in the list. */
export function CardPanel({ programme, title, go, steps, queue, children }: CardPanelProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const shown = useRef(programme);
  const { pending } = useDeciding();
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
        {pending && <span className="meta slow">Zapisuję…</span>}
        {steps}
      </div>
      {queue && <ToastSlot place="queue" />}
      <article key={programme} className="card" aria-label="Karta programu">{children}</article>
    </dialog>
  );
}
