import type { ItemRow } from '../../lib/contract';
import { NOT_GIVEN, deadlineCell, filed, overdue, startText, toneOf } from '../../lib/queue';

/** The deadline, and with it the day to start for as long as there is something to prepare, or how late we are. */
export function DeadlineCell({ row, today }: { row: ItemRow; today: string }) {
  if (!row.deadline_on && filed(row)) return <td className="when none" />;
  const says = deadlineCell(row, today);
  const late = overdue(row, today), ahead = row.start_by && row.deadline_on && row.deadline_on >= today && row.status !== 'zlozone';
  return (
    <td className={late ? 'when danger' : says === NOT_GIVEN ? 'when none' : 'when'}>
      {says}
      {(late || ahead) && <span className={`meta ${toneOf(row, today)}`}>{startText(row, today)}</span>}
    </td>
  );
}
