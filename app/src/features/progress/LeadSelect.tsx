import { usePeople, useSave } from '../../data/grants';
import { ApiError, unanswered } from '../../lib/api';
import type { ItemRow, ProjectCode } from '../../lib/contract';
import { inline } from '../../lib/queue';
import { useToast } from '../shell/Toast';
import { ChoiceSelect } from './ChoiceSelect';

/** Who leads. On a programme we take only the owner decides that; on an application anybody may write it down. */
export function LeadSelect({ project, row, isOwner }: { project: ProjectCode; row: ItemRow; isOwner: boolean }) {
  const people = usePeople(project).data ?? [];
  const save = useSave(project);
  const toast = useToast();
  if (!isOwner && row.item_type === 'program') return row.owner ?? 'nie wskazano';

  const value = row.owner_id ?? '';
  const nameOf = (id: string) => people.find((p) => p.id === id)?.name;
  const known = nameOf(value) !== undefined;

  /** The way back is to say again who led before; when nobody did, there is no such person. */
  async function lead(id: string, before?: string) {
    const say = toast.beginDecision();
    try {
      await save.mutateAsync({ keys: [row.key], patch: { owner: id } });
      say.show(`prowadzi ${nameOf(id) ?? ''}`, { title: row.title, undo: before ? () => void lead(before) : undefined });
    } catch (error) {
      if (!(error instanceof ApiError)) throw error;
      say.fail(inline(error.message), { title: row.title, retry: unanswered(error) ? () => void lead(id, before) : undefined });
    }
  }
  return (
    <ChoiceSelect label={`Prowadzi: ${row.title}`} value={value}
      options={[
        // Nobody, a name from the import, or somebody who has left: shown, but not something to choose.
        ...(known ? [] : [{ value, label: row.owner ?? 'Wskaż osobę', disabled: true }]),
        ...people.map((p) => ({ value: p.id, label: p.name })),
      ]}
      onChoose={(id) => lead(id, known ? value : undefined)} />
  );
}
