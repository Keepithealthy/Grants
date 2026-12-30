import { useEffect, useId, useRef } from 'react';
import type { ReactNode } from 'react';

const KEYS: [string, [keys: string[], what: string][]][] = [
  ['Decyzje', [
    [['T', 'N', 'W'], 'Dla nas? Tak, nie, nie wiem'],
    [['B', 'O', 'D'], 'Warto? Bierzemy, obserwujemy, odpuszczamy'],
    [['1–5'], 'Powód, gdy program nie jest dla nas'],
    [['J', 'K'], 'Następny i poprzedni program'],
    [['↓', '↑'], 'To samo, gdy jesteś w kolejce'],
    [['Esc'], 'Cofnij odpowiedź, potem z powrotem do kolejki'],
  ]],
  ['Wszędzie', [
    [['Ctrl', 'Z'], 'Cofnij, dopóki widać komunikat'],
    [['/'], 'Szukaj w Programach'],
    [['?'], 'Ta lista'],
  ]],
];

interface KeysProps { isOwner: boolean; on: boolean; onTurn: (on: boolean) => void; onClose: () => void }

/** What each key does. The same letters stand on the buttons, so nobody has to come back here to remember them. */
export function Keys({ isOwner, on, onTurn, onClose }: KeysProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const close = useRef<HTMLButtonElement>(null);
  const heading = useId();
  // The browser would put the focus on the first thing in it, which turns the keys off.
  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal();
    close.current?.focus();
  }, []);
  const own = (key: string) => (key === 'B' && !isOwner ? 'Z' : key);
  const said = (what: string): ReactNode => (isOwner ? what : what.replace('Bierzemy', 'Zaproponuj'));
  return (
    <dialog ref={dialog} className="window keys" aria-labelledby={heading} onClose={onClose}
            onClick={(e) => { if (e.target === dialog.current) dialog.current?.close(); }}>
      <div>
        <h2 id={heading}>Skróty klawiszowe</h2>
        {KEYS.map(([where, lines]) => (
          <section key={where}>
            <h3>{where}</h3>
            <dl>
              {lines.map(([keys, what]) => (
                <div key={what}><dt>{keys.map((k) => <kbd key={k}>{own(k)}</kbd>)}</dt><dd>{said(what)}</dd></div>
              ))}
            </dl>
          </section>
        ))}
        <footer>
          <label className="tick"><input type="checkbox" checked={on} onChange={(e) => onTurn(e.target.checked)} />Skróty włączone</label>
          <button ref={close} type="button" className="button" onClick={() => dialog.current?.close()}>Zamknij</button>
        </footer>
      </div>
    </dialog>
  );
}
