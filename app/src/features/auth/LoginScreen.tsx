import { useRef, useState } from 'react';
import { supabase } from '../../lib/supabase';
import { AlertIcon, Mark } from '../shell/icons';

/** Where the bars of the picture start, how long they are, and which of them is late: work, then the day it has to be in. */
const PICTURE: [from: number, length: number, late?: boolean][] = [
  [4, 17, true], [11, 14], [15, 22], [26, 12], [24, 27], [40, 16], [36, 33], [57, 15], [50, 36], [74, 17],
];

/** `notice` says why the person is here: their session ended, or their account has no access. */
export function LoginScreen({ notice }: { notice?: string | null }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [shown, setShown] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const secret = useRef<HTMLInputElement>(null);

  async function signIn(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setProblem(null);
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    setBusy(false);
    if (error) {
      setProblem(error.code === 'invalid_credentials' ? 'Nie pasuje adres albo hasło.'
        : error.status === 429 ? 'Za dużo prób. Spróbuj ponownie za kilka minut.'
        : error.status ? 'Logowanie się nie udało. Spróbuj ponownie.' : 'Brak połączenia.');
      secret.current?.select();
    }
  }

  const said = problem ?? notice;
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
      <main>
        <form onSubmit={(event) => void signIn(event)}>
          <h1>Zaloguj się</h1>
          {said && <p className="notice" role="alert" key={said}><AlertIcon />{said}</p>}
          <label className="field">
            Adres e-mail
            <input type="email" value={email} autoComplete="username" required autoFocus onChange={(e) => setEmail(e.target.value)} />
          </label>
          <div className="field">
            <label htmlFor="password">Hasło</label>
            <span className="with-button">
              <input id="password" ref={secret} type={shown ? 'text' : 'password'} value={password} autoComplete="current-password" required
                     onChange={(e) => setPassword(e.target.value)} />
              <button type="button" className="link" aria-pressed={shown} onClick={() => setShown(!shown)}>{shown ? 'Ukryj' : 'Pokaż'}</button>
            </span>
          </div>
          <button className="button primary" type="submit" disabled={busy}>{busy ? 'Loguję…' : 'Zaloguj'}</button>
          <p className="meta">Konta zakłada Jan. Rejestracji nie ma.</p>
        </form>
      </main>
    </div>
  );
}
