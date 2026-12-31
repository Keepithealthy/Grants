import { beforeEach, expect, test, vi } from 'vitest';

const calls: [number, number][] = [];
let total = 0;
/** What the library makes of an answer of the function "start", and what it was asked. */
let reply: { data: unknown; error: unknown; response?: Response };
const asked: unknown[] = [];

vi.mock('./supabase', () => ({
  supabase: {
    functions: { invoke: async (name: string, { body }: { body: unknown }) => { asked.push([name, body]); return reply; } },
    rpc: () => ({
      // like PostgREST: at most 1000 rows, and no error when there are more
      range: async (from: number, to: number) => {
        calls.push([from, to]);
        const last = Math.min(total - 1, to, from + 999);
        const rows = Array.from({ length: Math.max(0, last - from + 1) }, (_, i) => ({ key: `OPP-${from + i}` }));
        return { data: rows, error: null };
      },
      then: (done: (r: unknown) => unknown) =>
        done({ data: Array.from({ length: Math.min(total, 1000) }, (_, i) => ({ key: `OPP-${i}` })), error: null }),
    }),
  },
}));

const { api } = await import('./api');

beforeEach(() => { calls.length = 0; asked.length = 0; });

test('a list longer than one page is read to the end', async () => {
  total = 1203;
  const rows = await api.items('kih');
  expect(rows).toHaveLength(1203);
  expect(new Set(rows.map((r) => r.key)).size).toBe(1203);
  expect(calls).toEqual([[0, 999], [1000, 1999]]);
});

test('a short list takes one call', async () => {
  total = 3;
  expect(await api.items('kih')).toHaveLength(3);
  expect(calls).toEqual([[0, 999]]);
});

test('a list that ends exactly with a page takes one more call and gains nothing', async () => {
  total = 1000;
  expect(await api.items('kih')).toHaveLength(1000);
  expect(calls).toHaveLength(2);
});

const failed = (status: number, body: string) => ({ data: null, error: new Error('Edge Function returned a non-2xx status code'), response: new Response(body, { status }) });

test('a link says whom it is for, and takes a password', async () => {
  const ewa = { name: 'Ewa Kos', email: 'ewa@przyklad.test', projects: ['kih'] };
  reply = { data: ewa, error: null, response: new Response() };
  expect(await api.invited('0123')).toEqual(ewa);
  reply = { data: {}, error: null, response: new Response() };
  await api.setPassword('0123', 'dobre-haslo-1');
  expect(asked).toEqual([['start', { token: '0123' }], ['start', { token: '0123', password: 'dobre-haslo-1' }]]);
});

test('a link that does not work any more is told from a connection that does not', async () => {
  reply = failed(404, '{"error":"bad_link"}');
  await expect(api.invited('0123')).rejects.toMatchObject({ code: 'bad_link', message: 'Ten link już nie działa.' });
  reply = { data: null, error: new Error('Failed to send a request to the Edge Function') };
  await expect(api.invited('0123')).rejects.toMatchObject({ code: 'offline', message: 'Brak połączenia.' });
  vi.spyOn(console, 'error').mockImplementation(() => {});
  reply = failed(502, '<html>');
  await expect(api.setPassword('0123', 'dobre-haslo-1')).rejects.toMatchObject({ code: 'unknown', message: 'Coś poszło nie tak.' });
});
