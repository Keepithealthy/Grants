import { usePeople, useSave } from '../../data/grants';
import { ApiError } from '../../lib/api';
import type { ItemRow, ProjectCode } from '../../lib/contract';
import { useToast } from '../shell/Toast';
import { ChoiceSelect } from './ChoiceSelect';

const NOBODY = 'nie wskazano';

/** Who leads. On a programme we take only the owner decides that; on an application anybody may write it down. */
export function LeadSelect({ project, row, isOwner }: { project: ProjectCode; row: ItemRow; isOwner: boolean }) {
  const people = usePeople(project).data ?? [];
  const save = useSave(project);
  const toast = useToast();
  if (!isOwner && row.item_type === 'program') return row.owner ?? NOBODY;

  const value = row.owner_id ?? '';
  const known = people.some((p) => p.id === value);
  return (
    <ChoiceSelect label={`Prowadzi: ${row.title}`} value={value}
      options={[
        // Nobody, a name from the import, or somebody who has left: shown, but not something to choose.
        ...(known ? [] : [{ value, label: row.owner ?? NOBODY, disabled: true }]),
        ...people.map((p) => ({ value: p.id, label: p.name })),
      ]}
      onChoose={(id) => save.mutateAsync({ keys: [row.key], patch: { owner: id } }).then(
        () => toast.show(`${row.title}: prowadzi ${people.find((p) => p.id === id)?.name ?? ''}`),
        (error: unknown) => { if (error instanceof ApiError) toast.fail(error.message); else throw error; },
      )} />
  );
}
