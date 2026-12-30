import type { View } from '../../lib/route';
import { MENU } from './Shell';

const LINES = Array.from({ length: 16 }, (_, i) => `${52 + (i * 29) % 41}%`);
const list = LINES.map((width) => <p key={width}><i style={{ width }} /><i /></p>);

/** The shape of what is coming, so that nothing jumps when it comes. */
export function Skeleton({ view }: { view: View }) {
  return (
    <>
      <p className="vh" role="status">Wczytuję programy…</p>
      {view === 'decyzje' ? (
        <div className="two skeleton" aria-hidden="true">
          <div><div className="tabs" />{list}</div>
          <div>{LINES.slice(0, 7).map((width) => <i key={width} />)}</div>
        </div>
      ) : <>
        <div className="head"><h1>{MENU.find((m) => m.view === view)?.label}</h1></div>
        <div className="skeleton" aria-hidden="true"><div>{list}</div></div>
      </>}
    </>
  );
}
