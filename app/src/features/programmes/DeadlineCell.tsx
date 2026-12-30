import type { ItemRow } from '../../lib/contract';
import { deadlineCell, orderText, overdue, toneOf } from '../../lib/queue';

/** The deadline, and with it the day to start for as long as there is something to prepare, or how late we are. */
export function DeadlineCell({ row, today }: { row: ItemRow; today: string }) {
  if (row.item_type !== 'program') return <td className="when none">–</td>;
  const late = overdue(row, today), ahead = row.start_by && row.deadline_on && row.deadline_on >= today && row.status !== 'zlozone';
  return (
    <td className={late ? 'when danger' : 'when'}>
      {deadlineCell(row, today)}
      {(late || ahead) && <span className={`meta ${toneOf(row, today)}`}>{orderText(row, today)}</span>}
    </td>
  );
}
