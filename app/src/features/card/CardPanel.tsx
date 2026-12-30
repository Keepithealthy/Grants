import { useEffect, useRef } from 'react';
import type { ReactNode } from 'react';
import { focusCard, focusRow } from '../../lib/focus';
import { closeCard } from '../../lib/route';
import type { Go } from '../../lib/route';
import { BackIcon } from '../shell/icons';
import { ToastSlot } from '../shell/Toast';

/** The card over the screen. Closing it leads back to the programme's place in the list. */
export function CardPanel({ programme, go, children }: { programme: string; go: Go; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const shown = useRef(programme);
  useEffect(() => { shown.current = programme; }, [programme]);

  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal();
    focusCard();
    return () => focusRow(shown.current);
  }, []);

  // Escape closes a dialog by itself, so both ways out meet in `onClose`.
  return (
    <dialog ref={dialog} className="panel" aria-label="Karta programu" onClose={() => closeCard(go)}>
      <div className="bk"><button type="button" className="a" onClick={() => dialog.current?.close()}><BackIcon />Wróć</button></div>
      <article key={programme} className="card">{children}</article>
      <ToastSlot />
    </dialog>
  );
}
