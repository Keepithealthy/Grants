import type { ItemRow } from '../../lib/contract';
import { lead } from '../../lib/axis';
import { toneOf } from '../../lib/queue';

/** From today to the deadline: the time left, then the time the work takes. The words next to it say the same. */
export function Runway({ row, today }: { row: ItemRow; today: string }) {
  const left = lead(row, today);
  if (left === null) return null;
  return <div className={`runway ${toneOf(row, today)}`} aria-hidden="true"><i style={{ left: `${left}%` }} /></div>;
}
