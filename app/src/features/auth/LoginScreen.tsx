import { useRef, useState } from 'react';
import { supabase } from '../../lib/supabase';
import { AlertIcon } from '../shell/icons';
import { LoginFrame, PasswordField } from './LoginFrame';

/** `notice` says why the person is here: their session ended, or their account has no access. */
export function LoginScreen({ notice }: { notice?: string | null }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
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
    <LoginFrame>
      <form onSubmit={(event) => void signIn(event)}>
        <h1>Zaloguj się</h1>
        {said && <p className="notice" role="alert" key={said}><AlertIcon />{said}</p>}
        <label className="field">
          Adres e-mail
          <input type="email" value={email} autoComplete="username" required autoFocus onChange={(e) => setEmail(e.target.value)} />
        </label>
        <PasswordField label="Hasło" ref={secret} value={password} onText={setPassword} autoComplete="current-password" />
        <button className="button primary" type="submit" disabled={busy}>{busy ? 'Loguję…' : 'Zaloguj'}</button>
        <p className="meta">Konta zakłada Jan. Nie pamiętasz hasła? Poproś Jana o link do nowego.</p>
      </form>
    </LoginFrame>
  );
}
