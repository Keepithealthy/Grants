import { QueryClient, QueryClientProvider, onlineManager } from '@tanstack/react-query';
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ItemRow } from '../lib/contract';

/** What the database answers next; `calls` is everything that was sent. */
const calls: { name: string; args: Record<string, unknown> }[] = [];
type Answer = { data: unknown; error: { message: string; code?: string } | null; status: number };
let answer: (name: string, args: Record<string, unknown>) => Promise<Answer>;
const ok = (data: unknown): Answer => ({ data, error: null, status: 200 });
const refused = (message: string, code = '42501', status = 403): Answer => ({ data: null, error: { message, code }, status });

vi.mock('../lib/supabase', () => ({
  supabase: {
    rpc: (name: string, args: Record<string, unknown>) => {
      const sent = () => { calls.push({ name, args }); return answer(name, args); };
      return { range: sent, then: (done: (a: Answer) => unknown, fail: (e: unknown) => unknown) => sent().then(done, fail) };
    },
  },
}));

const { ApiError } = await import('../lib/api');
const { listenToWindow, queryDefaults, useAddOpinion, useAddProgramme, useDecide, useHistory, useItems, useLead, useRemoveProgramme } = await import('./grants');

const item = (key: string, given: Partial<ItemRow> = {}) =>
  ({ key, item_type: 'program', title: key, state: 'ocena', decided_at: null, deadline_on: '2027-02-01', ...given }) as ItemRow;

let client: QueryClient;
const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
const sent = (name: string) => calls.filter((c) => c.name === name);
const noConnection = async () => { throw new TypeError('Failed to fetch'); };

beforeEach(() => {
  calls.length = 0;
  client = new QueryClient({ defaultOptions: { ...queryDefaults, queries: { ...queryDefaults.queries, retry: false } } });
  answer = async (name) => ok(name === 'items' ? [item('A'), item('B'), item('T', { item_type: 'zadanie' })] : name === 'decide' ? 1 : []);
});
afterEach(() => { cleanup(); onlineManager.setOnline(true); });

/** The list, the history of A and the decisions, as an open card has them. */
async function openCard() {
  const { result } = renderHook(() => ({ items: useItems('kih'), history: useHistory('kih', 'A'), ...useDecide('kih') }), { wrapper });
  await waitFor(() => expect(result.current.items.isSuccess && result.current.history.isSuccess).toBe(true));
  return result;
}

describe('reading', () => {
  it('leaves out tasks, which no screen shows', async () => {
    const card = await openCard();
    expect(card.current.items.data?.map((r) => r.key)).toEqual(['A', 'B']);
  });

  it('keeps amounts in one piece on every screen, and names as they were written', async () => {
    answer = async () => ok([item('150 tys. EUR', { value_text: 'do 150 tys. EUR' })]);
    const { result } = renderHook(() => useItems('kih'), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data?.[0]).toMatchObject({ title: '150 tys. EUR', value_text: 'do 150\u00a0tys.\u00a0EUR' });
  });

  it('keeps the last list when a refresh fails, and does not talk about saving', async () => {
    const card = await openCard();
    answer = noConnection;
    await act(async () => { await card.current.items.refetch(); });
    await waitFor(() => expect(card.current.items.isRefetchError).toBe(true));
    expect(card.current.items.error?.message).toBe('Brak połączenia.');
    expect(card.current.items.data).toHaveLength(2);
  });
});

describe('deciding', () => {
  it('sends each row as it was read', async () => {
    const card = await openCard();
    const rows = [item('A', { state: 'zgoda', decided_at: '2027-01-01T10:00:00.123456+00:00', deadline_on: null }), item('B')];
    await act(async () => { await card.current.decide(rows, 'nie', { reason: 'Inny region' }); });
    expect(sent('decide')[0]?.args).toMatchObject({
      p_project: 'kih', p_keys: ['A', 'B'], p_to: 'nie', p_reason: 'Inny region',
      p_seen: {
        A: { state: 'zgoda', decided_at: '2027-01-01T10:00:00.123456+00:00', deadline_on: null },
        B: { state: 'ocena', decided_at: null, deadline_on: '2027-02-01' },
      },
    });
  });

  it('saves once when it is pressed twice, and says the second press did nothing', async () => {
    const card = await openCard();
    const { decide } = card.current;
    let results: (number | null)[] = [];
    await act(async () => { results = await Promise.all([decide([item('A')], 'obserwuje'), decide([item('A')], 'obserwuje')]); });
    expect(sent('decide')).toHaveLength(1);
    expect(results).toEqual([1, null]);
  });

  it('saves what was decided meanwhile about another programme right after, not over it', async () => {
    const card = await openCard();
    const { decide, undo } = card.current;
    const usual = answer;
    let running = 0, most = 0;
    answer = async (name, args) => {
      if (name !== 'decide') return usual(name, args);
      running += 1; most = Math.max(most, running);
      await new Promise((done) => setTimeout(done, 5));
      running -= 1;
      return usual(name, args);
    };
    let results: (number | null)[] = [];
    await act(async () => { results = await Promise.all([decide([item('A')], 'zlozone'), decide([item('B')], 'zlozone'), undo(['C'])]); });
    expect(results).toEqual([1, 1, 1]);
    expect(most).toBe(1);
    expect(sent('decide').map((c) => (c.args.p_keys as string[])[0])).toEqual(['A', 'B', 'C']);
    expect(card.current.pending).toBe(false);
  });

  it('sends the next decision without waiting for the long list to be read again', async () => {
    const card = await openCard();
    const usual = answer;
    let read = () => {};
    answer = async (name, args) => {
      if (name === 'items') await new Promise<void>((done) => { read = done; });
      return usual(name, args);
    };
    const { decide } = card.current;
    const over: string[] = [];
    await act(async () => {
      void decide([item('A')], 'zlozone').then(() => over.push('A'));
      void decide([item('B')], 'zlozone').then(() => over.push('B'));
      await new Promise((done) => setTimeout(done, 20));
    });
    expect(sent('decide')).toHaveLength(2);
    // Until the list is read again both stay where they were, marked as being saved.
    expect(over).toEqual([]);
    expect([card.current.saving('A'), card.current.saving('B'), card.current.saving('C')]).toEqual([true, true, false]);
    await act(async () => { read(); await new Promise((done) => setTimeout(done, 20)); });
    expect(over.sort()).toEqual(['A', 'B']);
    expect([card.current.saving('A'), card.current.pending]).toEqual([false, false]);
  });

  it('does not send what still waits once the person has left', async () => {
    const usual = answer;
    answer = async (name, args) => { if (name === 'decide') await new Promise((done) => setTimeout(done, 20)); return usual(name, args); };
    const { result, unmount } = renderHook(() => useDecide('kih'), { wrapper });
    const both = [result.current.decide([item('A')], 'zlozone'), result.current.decide([item('B')], 'zlozone')];
    await act(async () => { await Promise.resolve(); });
    unmount();
    expect(await Promise.all(both)).toEqual([1, null]);
    expect(sent('decide')).toHaveLength(1);
  });

  it('can say when nothing waits any more', async () => {
    const card = await openCard();
    const { decide, idle } = card.current;
    let saved = [false, false];
    await act(async () => { void decide([item('A')], 'zlozone'); void decide([item('B')], 'zlozone'); saved = [await idle(), await idle()]; });
    expect(sent('decide')).toHaveLength(2);
    expect(saved).toEqual([true, true]);
    answer = async (name) => (name === 'decide' ? refused('changed_meanwhile: A') : ok([]));
    await act(async () => { decide([item('A')], 'zlozone').catch(() => {}); saved = [await idle(), await idle()]; });
    expect(saved).toEqual([false, true]);
  });

  it('goes on to the next one when the first could not be saved', async () => {
    const card = await openCard();
    const { decide } = card.current;
    const usual = answer;
    answer = async (name, args) => (name === 'decide' && (args.p_keys as string[])[0] === 'A' ? refused('changed_meanwhile: A') : usual(name, args));
    let results: PromiseSettledResult<number | null>[] = [];
    await act(async () => { results = await Promise.allSettled([decide([item('A')], 'zlozone'), decide([item('B')], 'zlozone')]); });
    expect(results.map((r) => r.status)).toEqual(['rejected', 'fulfilled']);
  });

  it('is over only when the list has been read again, after success and after failure', async () => {
    const card = await openCard();
    const read = () => [sent('items').length, sent('history').length];
    expect(read()).toEqual([1, 1]);
    await act(async () => { await card.current.decide([item('A')], 'obserwuje'); });
    expect(read()).toEqual([2, 2]);
    const usual = answer;
    answer = async (name, args) => (name === 'decide' ? refused('changed_meanwhile: A') : usual(name, args));
    await act(async () => { await card.current.decide([item('A')], 'nie', { reason: 'x' }).catch(() => {}); });
    expect(read()).toEqual([3, 3]);
    expect(card.current.pending).toBe(false);
  });

  it('counts as saved although the list could not be read again', async () => {
    const card = await openCard();
    answer = async (name) => (name === 'decide' ? ok(1) : noConnection());
    let saved: number | null = null;
    await act(async () => { saved = await card.current.decide([item('A')], 'obserwuje'); });
    expect(saved).toBe(1);
  });

  it('undoes by key', async () => {
    const card = await openCard();
    await act(async () => { await card.current.undo(['A', 'B']); });
    expect(sent('decide')[0]?.args).toMatchObject({ p_keys: ['A', 'B'], p_to: 'cofnij' });
  });

  it('fails at once without a connection, and nothing is sent when it comes back', async () => {
    const card = await openCard();
    onlineManager.setOnline(false);
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    answer = noConnection;
    let failure: unknown;
    await act(async () => { await card.current.decide([item('A')], 'obserwuje').catch((e: unknown) => { failure = e; }); });
    expect(failure).toMatchObject({ code: 'offline', message: 'Brak połączenia. Nic nie zostało zapisane.' });
    const before = sent('decide').length;
    await act(async () => { onlineManager.setOnline(true); await new Promise((done) => setTimeout(done, 20)); });
    expect(sent('decide')).toHaveLength(before);
  });
});

describe('a failure', () => {
  /** `silent`: nor can the list be read again. */
  const failure = async (given: Answer | Error, silent = false) => {
    const card = await openCard();
    const usual = answer;
    answer = async (name, args) => {
      if (name !== 'decide') return silent ? noConnection() : usual(name, args);
      if (given instanceof Error) throw given;
      return given;
    };
    let caught: unknown;
    await act(async () => { await card.current.decide([item('A')], 'zgoda').catch((e: unknown) => { caught = e; }); });
    answer = usual;
    expect(caught).toBeInstanceOf(ApiError);
    return caught as InstanceType<typeof ApiError>;
  };

  it('names the programmes somebody changed', async () => {
    expect(await failure(refused('changed_meanwhile: OPP-8001-K, OWN-0002')))
      .toMatchObject({ code: 'changed_meanwhile', keys: ['OPP-8001-K', 'OWN-0002'], message: 'Ktoś właśnie to zmienił. Pokazuję aktualny stan.' });
  });

  it('tells a missing right from an expired session, although the database gives both the same number', async () => {
    expect(await failure(refused('not_an_owner'))).toMatchObject({ code: 'not_an_owner', keys: [], message: 'To może zrobić tylko Jan.' });
    const text = 'Sesja wygasła. Zaloguj się ponownie, nic nie zostało zapisane.';
    expect(await failure(refused('permission denied for function decide', '42501', 401))).toMatchObject({ code: 'signed_out', message: text });
    expect(await failure(refused('JWT expired', 'PGRST303', 401))).toMatchObject({ code: 'signed_out', message: text });
  });

  it('is offline when the answer never came, whoever noticed it', async () => {
    expect((await failure(new TypeError('Load failed'))).code).toBe('offline');
    expect((await failure({ data: null, error: { message: 'TypeError: Failed to fetch' }, status: 0 })).code).toBe('offline');
  });

  it('leaves a doubt only as long as the list has not been read again', async () => {
    // The request left; whether it arrived nobody knows, until the list shows no change.
    expect((await failure(new TypeError('Load failed'), true)).message).toBe('Brak połączenia. Sprawdź, czy zmiana się zapisała.');
    expect((await failure(new TypeError('Load failed'))).message).toBe('Brak połączenia. Nic nie zostało zapisane.');
  });

  it('is said in Polish also when we do not know it, without promising what we cannot know', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(await failure({ data: null, error: { message: 'upstream request timeout' }, status: 504 }, true))
      .toMatchObject({ code: 'unknown', message: 'Coś poszło nie tak. Sprawdź, czy zmiana się zapisała.' });
    expect(await failure(refused('invalid input syntax for type date', '22007', 400)))
      .toMatchObject({ code: 'unknown', message: 'Coś poszło nie tak. Nic nie zostało zapisane.' });
  });
});

it('reads the list again when the person comes back to the window, also when it was in sight all the time', async () => {
  listenToWindow();
  await openCard();
  await act(async () => { window.dispatchEvent(new Event('focus')); await new Promise((done) => setTimeout(done, 20)); });
  expect(sent('items')).toHaveLength(2);
});

it('reads the list again as soon as the connection is back', async () => {
  await openCard();
  onlineManager.setOnline(false);
  await act(async () => { onlineManager.setOnline(true); await new Promise((done) => setTimeout(done, 20)); });
  expect(sent('items')).toHaveLength(2);
});

describe('writing something new', () => {
  it('reads the history again after an opinion', async () => {
    const { result } = renderHook(() => ({ history: useHistory('kih', 'A'), opinion: useAddOpinion('kih') }), { wrapper });
    await waitFor(() => expect(result.current.history.isSuccess).toBe(true));
    await act(async () => { await result.current.opinion.mutateAsync({ key: 'A', body: 'Pasuje' }); });
    expect(sent('add_opinion')[0]?.args).toEqual({ p_project: 'kih', p_key: 'A', p_body: 'Pasuje' });
    expect(sent('history')).toHaveLength(2);
  });

  it('is saved when only its answer was lost: the list, or the history, read again shows it', async () => {
    const { result } = renderHook(() => ({
      items: useItems('kih'), history: useHistory('kih', 'A'),
      add: useAddProgramme('kih'), opinion: useAddOpinion('kih'), lead: useLead('kih'),
    }), { wrapper });
    const said = { kind: 'opinia', body: 'Pasuje' };
    let rows = [item('A')], history = [said]; // the same words were there before
    answer = async (name) => (name === 'items' ? ok(rows) : name === 'history' ? ok(history) : noConnection());
    await waitFor(() => expect(result.current.items.isSuccess && result.current.history.isSuccess).toBe(true));
    const add = () => result.current.add.mutateAsync({ title: 'Nowy', url: '', deadline: '', anyway: false });
    const opinion = () => result.current.opinion.mutateAsync({ key: 'A', body: 'Pasuje' });
    const lead = () => result.current.lead.mutateAsync({ key: 'A', owner: 'kto' });
    await act(async () => {
      for (const send of [add, opinion, lead]) await expect(send()).rejects.toMatchObject({ message: 'Brak połączenia. Nic nie zostało zapisane.' });
      history = [said, said];
      await opinion();
      rows = [item('A', { owner_id: 'kto' }), item('OWN-1', { title: 'Nowy' })];
      expect(await add()).toBe('OWN-1');
      await lead();
    });
  });

  it('stays in doubt when nothing had been read before it: a reading that began earlier cannot tell', async () => {
    let come = () => {};
    const there = new Promise<void>((done) => { come = done; });
    answer = async (name) => { if (name === 'history') { await there; return ok([]); } return noConnection(); };
    const { result } = renderHook(() => ({ history: useHistory('kih', 'A'), opinion: useAddOpinion('kih') }), { wrapper });
    await act(async () => {
      const said = result.current.opinion.mutateAsync({ key: 'A', body: 'Pasuje' }).catch((error: Error) => error.message);
      come();
      expect(await said).toBe('Brak połączenia. Sprawdź, czy zmiana się zapisała.');
    });
  });

  it('is gone from the list when it is taken back', async () => {
    const { result } = renderHook(() => ({ items: useItems('kih'), remove: useRemoveProgramme('kih') }), { wrapper });
    await waitFor(() => expect(result.current.items.isSuccess).toBe(true));
    await act(async () => { await result.current.remove.mutateAsync('A'); });
    expect(sent('remove_item')[0]?.args).toEqual({ p_project: 'kih', p_key: 'A' });
    expect(sent('items')).toHaveLength(2);
  });

  it('sends no link and no date when none was given', async () => {
    const { result } = renderHook(() => useAddProgramme('kih'), { wrapper });
    await act(async () => { await result.current.mutateAsync({ title: 'Nowy', url: '', deadline: '', anyway: false }); });
    expect(sent('add_item')[0]?.args).toMatchObject({ p_title: 'Nowy', p_item_type: 'program', p_url: null, p_deadline: null, p_anyway: false });
  });
});
