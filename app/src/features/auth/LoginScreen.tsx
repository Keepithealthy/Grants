import { useState } from 'react';
import { supabase } from '../../lib/supabase';

export function LoginScreen({ refusal }: { refusal?: string | null }) {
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
    if (error) setProblem(/invalid login/i.test(error.message) ? 'Nie pasuje adres albo hasło.' : error.message);
  }

  return (
    <main className="login">
      <form className="login-card" onSubmit={signIn}>
        <h1 className="login-title">Granty</h1>
        <p className="login-sub">Nabory, wnioski i terminy Keep It Healthy.</p>
        {refusal && <p className="notice notice-stop">{refusal}</p>}
        <label className="field">
          <span>Adres e-mail</span>
          <input type="email" value={email} autoComplete="username" required
                 onChange={(e) => setEmail(e.target.value)} />
        </label>
        <label className="field">
          <span>Hasło</span>
          <input type="password" value={password} autoComplete="current-password" required
                 onChange={(e) => setPassword(e.target.value)} />
        </label>
        {problem && <p className="notice notice-stop">{problem}</p>}
        <button className="btn btn-primary" type="submit" disabled={busy}>
          {busy ? 'Loguję…' : 'Zaloguj'}
        </button>
        <p className="login-foot">Konta zakłada właścicielka. Rejestracji nie ma.</p>
      </form>
    </main>
  );
}
