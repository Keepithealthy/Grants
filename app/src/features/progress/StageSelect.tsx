import { useDeciding } from '../../data/deciding';
import type { DecideTo, ItemRow } from '../../lib/contract';
import { resultText } from '../../lib/queue';
import { ChoiceSelect } from './ChoiceSelect';

const STAGES = ['przygotowanie', 'zlozone', 'przyznane', 'odrzucone'] as const;

/** How far an application is. Only the owner takes one back to preparation, when somebody leads it, or lets go of what we took. */
export function StageSelect({ row, isOwner, label = 'Etap' }: { row: ItemRow; isOwner: boolean; label?: string }) {
  const { decide } = useDeciding();
  const known = STAGES.some((s) => s === row.status);
  const nobody = row.item_type === 'program' && !row.owner_id;
  return (
    <ChoiceSelect label={label} value={row.status ?? ''} onChoose={(to) => decide([row], to as DecideTo)} options={[
      ...(known ? [] : [{ value: row.status ?? '', label: resultText(row.status), disabled: true }]),
      ...STAGES.map((s) => ({
        value: s, label: s === 'przygotowanie' ? 'Przygotowanie' : resultText(s),
        disabled: s === 'przygotowanie' && row.status !== s && (!isOwner || nobody),
      })),
      ...(isOwner && row.item_type === 'program' && row.state === 'w_toku' ? [{ value: 'odpuszczone', label: 'Odpuszczamy' }] : []),
    ]} />
  );
}
