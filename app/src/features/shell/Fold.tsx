import { flushSync } from 'react-dom';
import type { ItemRow } from '../../lib/contract';
import type { useFolded } from '../../lib/folded';
import { DownIcon } from './icons';

interface FoldProps {
  name: string;
  /** What the order goes by, where the rows do not say it. */
  order?: string;
  rows: ItemRow[];
  folding: ReturnType<typeof useFolded>;
  /** The programme whose card is open. */
  open: string | null;
}

/** The heading of a part of a list. Pressed, it folds the part away; how many there are, and that the open one is there, stays. */
export function Fold({ name, order, rows, folding: { isFolded, turn }, open }: FoldProps) {
  const folded = isFolded(name), keys = rows.map((r) => r.key);

  /** Its rows go away from under a heading that was stuck to the top: it comes back there, so that a second press undoes the first. */
  function press(heading: HTMLElement) {
    flushSync(() => turn(name));
    heading.scrollIntoView({ block: 'nearest' });
  }
  return (
    <button type="button" className="fold" aria-expanded={!folded} aria-current={(folded && open && keys.includes(open)) || undefined}
            data-holds={folded ? keys.join(' ') : undefined} onClick={(e) => press(e.currentTarget)}>
      <DownIcon /><span className="ellipsis">{name}{order && <span>, {order}</span>}</span> <b>{keys.length || ''}</b>
    </button>
  );
}
