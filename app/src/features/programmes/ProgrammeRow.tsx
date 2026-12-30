import type { MouseEvent, ReactNode } from 'react';
import type { ItemRow } from '../../lib/contract';

interface ProgrammeRowProps {
  row: ItemRow;
  below: string;
  /** Its card is open. */
  current: boolean;
  onOpen: () => void;
  ticked?: boolean;
  before?: ReactNode;
  children: ReactNode;
}

/** A programme in a table. Its name is the button; for a hand the whole line is. */
export function ProgrammeRow({ row, below, current, onOpen, ticked, before, children }: ProgrammeRowProps) {
  const press = (event: MouseEvent) => { if (!(event.target as Element).closest('button, label, select')) onOpen(); };
  return (
    <tr className={ticked ? 'ticked' : undefined} aria-current={current || undefined} onClick={press}>
      {before}
      <td title={row.title}>
        <button type="button" className="name" data-key={row.key} onClick={onOpen}>{row.title}</button>
        <span className="meta ellipsis">{below}</span>
      </td>
      {children}
    </tr>
  );
}
