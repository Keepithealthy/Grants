import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

type Session = { user: { id: string } } | null;
let session: Session, tell: (event: string, next: Session) => void;
let answer: () => Promise<{ data: unknown; error: { message: string } | null; status: number }>;
const end = async () => { session = null; tell('SIGNED_OUT', null); return { error: null }; };

vi.mock('../../lib/supabase', () => ({
  supabase: {
    auth: {
      getSession: async () => ({ data: { session } }),
      onAuthStateChange: (callback: typeof tell) => { tell = callback; return { data: { subscription: { unsubscribe() {} } } }; },
      signOut: () => end(),
    },
    rpc: () => ({ then: (done: (a: unknown) => unknown, fail: (e: unknown) => unknown) => answer().then(done, fail) }),
  },
}));

const { AuthProvider, useAuth } = await import('./AuthProvider');
const { api } = await import('../../lib/api');

function Who() {
  const { member, refusal, ended, failure, signOut } = useAuth();
  return <><p data-testid="who">{member?.name ?? '–'}|{refusal ?? '–'}|{ended ?? '–'}|{failure ?? '–'}</p><button onClick={() => void signOut()}>Wyloguj</button></>;
}
const says = (text: string) => waitFor(() => expect(screen.getByTestId('who').textContent).toBe(text));

let client: QueryClient;
beforeEach(async () => {
  session = { user: { id: 'u1' } };
  answer = async () => ({ data: [{ id: 'm1', name: 'Jan', projects: ['kih'] }], error: null, status: 200 });
  client = new QueryClient();
});
afterEach(cleanup);
const start = () => render(<QueryClientProvider client={client}><AuthProvider><Who /></AuthProvider></QueryClientProvider>);

describe('the session', () => {
  it('says that it ended when nobody signed out', async () => {
    start();
    await says('Jan|–|–|–');
    await act(end);
    await says('–|–|Sesja wygasła. Zaloguj się ponownie.|–');
  });

  it('says that nothing was saved when the end came with a decision', async () => {
    start();
    await says('Jan|–|–|–');
    answer = async () => ({ data: null, error: { message: 'JWT expired' }, status: 401 });
    await act(async () => { await api.addOpinion('kih', 'A', 'x').catch(() => {}); });
    await says('–|–|Sesja wygasła. Zaloguj się ponownie, nic nie zostało zapisane.|–');
  });

  it('says nothing after Wyloguj, and forgets what was read', async () => {
    start();
    await says('Jan|–|–|–');
    client.setQueryData(['items', 'kih'], []);
    await act(async () => { fireEvent.click(screen.getByText('Wyloguj')); });
    await says('–|–|–|–');
    expect(client.getQueryData(['items', 'kih'])).toBeUndefined();
  });

  it('forgets what was read when somebody else signs in', async () => {
    start();
    await says('Jan|–|–|–');
    client.setQueryData(['items', 'kih'], []);
    await act(async () => { tell('SIGNED_IN', { user: { id: 'u1' } }); });
    expect(client.getQueryData(['items', 'kih'])).toEqual([]);
    await act(async () => { tell('SIGNED_IN', { user: { id: 'u2' } }); });
    expect(client.getQueryData(['items', 'kih'])).toBeUndefined();
  });
});

describe('who is signed in', () => {
  it('stays known when the answer does not come during a refresh', async () => {
    start();
    await says('Jan|–|–|–');
    answer = async () => { throw new TypeError('Failed to fetch'); };
    await act(async () => { await client.refetchQueries({ queryKey: ['me'] }); });
    await says('Jan|–|–|–');
  });

  it('is refused only when the database says so', async () => {
    answer = async () => ({ data: null, error: { message: 'not_a_member' }, status: 403 });
    start();
    await says('–|To konto nie ma dostępu. Poproś Jana o dopisanie Twojego adresu.|–|–');
  });

  it('is not refused for want of a connection', async () => {
    answer = async () => { throw new TypeError('Failed to fetch'); };
    start();
    await says('–|–|–|Brak połączenia.');
  });
});
