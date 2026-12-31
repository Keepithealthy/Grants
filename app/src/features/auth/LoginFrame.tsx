import { useId, useState } from 'react';
import type { InputHTMLAttributes, ReactNode, Ref } from 'react';
import { Mark } from '../shell/icons';

/** Where the bars of the picture start, how long they are, and which of them is late: work, then the day it has to be in. */
const PICTURE: [from: number, length: number, late?: boolean][] = [
  [4, 17, true], [11, 14], [15, 22], [26, 12], [24, 27], [40, 16], [36, 33], [57, 15], [50, 36], [74, 17],
];

/** What anybody meets before they are inside: what the app is about, and beside it the way in. */
export function LoginFrame({ children }: { children: ReactNode }) {
  return (
    <div className="login">
      <header>
        <p className="brand"><Mark />Granty</p>
        <div className="picture" aria-hidden="true">
          {PICTURE.map(([from, length, late]) => (
            <i key={from} className={late ? 'late' : undefined} style={{ marginLeft: `${from}%`, width: `${length}%` }} />
          ))}
        </div>
        <p className="motto">Które programy są dla nas i od którego zacząć.</p>
      </header>
      <main>{children}</main>
    </div>
  );
}

type PasswordProps = { label: string; onText: (text: string) => void; ref: Ref<HTMLInputElement> } & InputHTMLAttributes<HTMLInputElement>;

export function PasswordField({ label, onText, ref, ...input }: PasswordProps) {
  const id = useId();
  const [shown, setShown] = useState(false);
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <span className="with-button">
        <input id={id} ref={ref} type={shown ? 'text' : 'password'} required onChange={(e) => onText(e.target.value)} {...input} />
        <button type="button" className="link" aria-pressed={shown} onClick={() => setShown(!shown)}>{shown ? 'Ukryj' : 'Pokaż'}</button>
      </span>
    </div>
  );
}
