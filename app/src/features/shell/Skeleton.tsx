import type { View } from '../../lib/route';
import { MENU } from './Shell';

const LINES = Array.from({ length: 16 }, (_, i) => `${52 + (i * 29) % 41}%`);
const list = LINES.map((width) => <p key={width}><i style={{ width }} /><i /></p>);

/** The shape of what is coming, so that nothing jumps when it comes. */
export function Skeleton({ view }: { view: View }) {
  const queue = view === 'decyzje';
  return (
    <>
      <p className="vh" role="status">Wczytuję programy…</p>
      <div className={queue ? 'vh' : 'head'}><h1 tabIndex={-1}>{MENU.find((m) => m.view === view)?.label}</h1></div>
      {queue ? (
        <div className="two skeleton" aria-hidden="true">
          <div><div className="tabs" />{list}</div>
          <div className="card">{LINES.slice(0, 7).map((width) => <i key={width} />)}</div>
        </div>
      ) : <div className="skeleton" aria-hidden="true"><div>{list}</div></div>}
    </>
  );
}
