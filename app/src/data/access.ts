/** The list only the owner sees: who may use the app, what each of them sees, and the links that let them in. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { UseMutationResult, UseQueryResult } from '@tanstack/react-query';
import { api } from '../lib/api';
import type { ApiError } from '../lib/api';
import type { AccessRow, ProjectCode } from '../lib/contract';

const LIST = ['access'];

export function useAccess(): UseQueryResult<AccessRow[], ApiError> {
  return useQuery<AccessRow[], ApiError>({ queryKey: LIST, queryFn: () => api.access() });
}

/** The list is read again after a failure too, because an answer can get lost on its way. Who can lead work follows from it. */
function useChange<Args, Answer>(send: (args: Args) => Promise<Answer>): UseMutationResult<Answer, ApiError, Args> {
  const client = useQueryClient();
  return useMutation({
    mutationFn: send,
    onSettled: () => Promise.all([LIST, ['people']].map((queryKey) => client.invalidateQueries({ queryKey }))),
  });
}

/** The answer goes straight into the list, which would show the opposite if it could not be read again. */
export function useSetAccess() {
  const client = useQueryClient();
  return useChange(async ({ member, project, on }: { member: string; project: ProjectCode; on: boolean }) => {
    const row = await api.setAccess(member, project, on);
    client.setQueryData<AccessRow[]>(LIST, (all) => all?.map((person) => (person.id === row.id ? row : person)));
  });
}
/** Both resolve to the secret part of a link. */
export const useAddPerson = () => useChange(({ name, email, projects }: { name: string; email: string; projects: ProjectCode[] }) => api.addPerson(name, email, projects));
export const useNewLink = () => useChange((member: string) => api.newLink(member));
