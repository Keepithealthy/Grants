import { useState } from 'react';
import { supabase } from '../../lib/supabase';

/** `notice` says why the person is here: their session ended, or their account has no access. */
export function LoginScreen({ notice }: { notice?: string | null }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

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
    }
  }

  return (
    <main className="full-page">
      <form className="sign-in" onSubmit={signIn}>
        <h1>Granty</h1>
        {notice && !problem && <p className="bad" role="alert">{notice}</p>}
        <label>
          Adres e-mail
          <input type="email" value={email} autoComplete="username" required
                 onChange={(e) => setEmail(e.target.value)} />
        </label>
        <label>
          Hasło
          <input type="password" value={password} autoComplete="current-password" required
                 onChange={(e) => setPassword(e.target.value)} />
        </label>
        {problem && <p className="bad" role="alert">{problem}</p>}
        <button className="b pri" type="submit" disabled={busy}>{busy ? 'Loguję…' : 'Zaloguj'}</button>
        <p className="meta">Konta zakłada Jan. Rejestracji nie ma.</p>
      </form>
    </main>
  );
}
