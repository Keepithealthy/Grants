import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../lib/api';
import type { ItemRow, ProjectCode, SavePatch } from '../../lib/contract';

export const itemsKey = (project: ProjectCode) => ['items', project] as const;

export function useItems(project: ProjectCode) {
  return useQuery({ queryKey: itemsKey(project), queryFn: () => api.items(project), staleTime: 30_000 });
}

export function useResources(project: ProjectCode) {
  return useQuery({ queryKey: ['resources', project], queryFn: () => api.resources(project), staleTime: 60_000 });
}

export function useHistory(project: ProjectCode, key: string | null) {
  return useQuery({
    queryKey: ['history', project, key],
    queryFn: () => api.history(project, key as string),
    enabled: Boolean(key),
  });
}

/**
 * Writes a patch and shows it immediately, then puts the old value back if the database refuses it — which it does
 * for a status the row's type does not allow, so the refusal has to be visible rather than swallowed.
 */
export function useSave(project: ProjectCode) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ keys, patch }: { keys: string[]; patch: SavePatch }) => api.save(project, keys, patch),
    onMutate: async ({ keys, patch }) => {
      await client.cancelQueries({ queryKey: itemsKey(project) });
      const previous = client.getQueryData<ItemRow[]>(itemsKey(project));
      client.setQueryData<ItemRow[]>(itemsKey(project), (rows) =>
        (rows ?? []).map((row) => (keys.includes(row.key) ? applyPatch(row, patch) : row)));
      return { previous };
    },
    onError: (_error, _vars, context) => {
      if (context?.previous) client.setQueryData(itemsKey(project), context.previous);
    },
    onSettled: () => { void client.invalidateQueries({ queryKey: itemsKey(project) }); },
  });
}

function applyPatch(row: ItemRow, patch: SavePatch): ItemRow {
  const next: ItemRow = { ...row, steps: { ...row.steps }, changed_at: new Date().toISOString() };
  for (const [field, value] of Object.entries(patch)) {
    if (field.startsWith('step_')) next.steps[field.replace('step_', '')] = Boolean(value);
    else (next as unknown as Record<string, unknown>)[field] = value;
  }
  return next;
}

export function useRemove(project: ProjectCode) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (key: string) => api.removeItem(project, key),
    onSuccess: () => { void client.invalidateQueries({ queryKey: itemsKey(project) }); },
  });
}
