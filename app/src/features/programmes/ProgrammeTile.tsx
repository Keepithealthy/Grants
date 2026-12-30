import type { ItemRow } from '../../lib/contract';
import { amount, capital, deadlineShort, startText, toneOf } from '../../lib/queue';

interface ProgrammeTileProps { row: ItemRow; today: string; current?: boolean; saving?: boolean; onOpen: () => void }

/** A programme in a list one goes through: its name and how long is left, what and how much, and when the work has to start. */
export function ProgrammeTile({ row, today, current, saving, onOpen }: ProgrammeTileProps) {
  return (
    <button type="button" className="row" data-key={row.key} title={row.title} aria-current={current || undefined} aria-busy={saving || undefined}
            onClick={onOpen}>
      <span><strong className="ellipsis">{row.title}</strong> {row.deadline_on && <span>{deadlineShort(row, today)}</span>}</span>
      <span>
        <span className="ellipsis">{[row.kind && capital(row.kind), amount(row)].filter(Boolean).join(', ')}</span>{' '}
        <span className={toneOf(row, today)}>{saving ? 'zapisuję…' : startText(row, today)}</span>
      </span>
    </button>
  );
}
