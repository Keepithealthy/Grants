import { beforeEach, expect, test, vi } from 'vitest';

const calls: [number, number][] = [];
let total = 0;

vi.mock('./supabase', () => ({
  supabase: {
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

beforeEach(() => { calls.length = 0; });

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
