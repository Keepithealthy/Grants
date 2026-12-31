import { useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '../../lib/api';
import type { ApiError } from '../../lib/api';
import type { Invited } from '../../lib/contract';
import { passwordProblem, projectNames } from '../../lib/people';
import { supabase } from '../../lib/supabase';
import { AlertIcon } from '../shell/icons';
import { LoginFrame, PasswordField } from './LoginFrame';

/** The app from its beginning, without the link: what it was good for is done, and nobody can come back to it. */
const openApp = () => window.location.replace(window.location.pathname);

/** What an invitation link opens: whoever has it chooses a password and is inside. */
export function StartScreen({ token }: { token: string }) {
  const link = useQuery<Invited, ApiError>({ queryKey: ['invitation', token], queryFn: () => api.invited(token), staleTime: Infinity });
  const [password, setPassword] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const [used, setUsed] = useState(false);
  const [busy, setBusy] = useState(false);
  const secret = useRef<HTMLInputElement>(null);

  async function enter(event: FormEvent, email: string) {
    event.preventDefault();
    const wrong = passwordProblem(password);
    setProblem(wrong);
    if (wrong) { secret.current?.focus(); return; }
    setBusy(true);
    const failure = await api.setPassword(token, password).then(() => null, (error: ApiError) => error);
    // Its answer can get lost and a link does not work twice, so whether the password is set is learnt by using it.
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (!error) { openApp(); return; }
    setBusy(false);
    if (failure?.code === 'bad_link') setUsed(true);
    else setProblem(`${failure?.message ?? 'Hasło jest ustawione, ale logowanie się nie udało.'} Spróbuj ponownie.`);
  }

  if (used || link.error?.code === 'bad_link') {
    return (
      <LoginFrame>
        <div>
          <h1>Ten link już nie działa</h1>
          <p role="alert">Działa raz i przez 7 dni. Jeśli masz już hasło, zaloguj się. Jeśli nie, poproś Jana o nowy link.</p>
          <button type="button" className="button primary" autoFocus onClick={openApp}>Otwórz Granty</button>
        </div>
      </LoginFrame>
    );
  }
  if (!link.data) {
    return (
      <LoginFrame>
        {link.isError ? (
          <div>
            <h1>Nie udało się sprawdzić linku</h1>
            <p role="alert">{link.error.message}</p>
            <button type="button" className="button primary" onClick={() => void link.refetch()}>Spróbuj ponownie</button>
          </div>
        ) : <p className="slow">Sprawdzam link…</p>}
      </LoginFrame>
    );
  }
  const { name, email, projects } = link.data;
  return (
    <LoginFrame>
      <form noValidate onSubmit={(event) => void enter(event, email)}>
        <h1>Cześć, {name.split(/\s/)[0]}. Ustaw hasło</h1>
        <p className="meta">
          Potem wchodzisz do Grantów adresem {email} i tym hasłem.{projects.length > 0 && ` Zobaczysz: ${projectNames(projects)}.`}
        </p>
        {problem && <p className="notice" role="alert" key={problem}><AlertIcon />{problem}</p>}
        {/* for the browser, which offers to remember the password together with it */}
        <input type="email" value={email} autoComplete="username" readOnly hidden />
        <PasswordField label="Hasło, co najmniej 12 znaków" ref={secret} value={password} onText={setPassword} autoComplete="new-password" autoFocus />
        <button className="button primary" type="submit" disabled={busy}>{busy ? 'Ustawiam…' : 'Ustaw i wejdź'}</button>
      </form>
    </LoginFrame>
  );
}
