import type { CSSProperties } from 'react';
import type { ItemRow } from '../../lib/contract';
import { bar } from '../../lib/axis';
import { amount, capital, orderText, toneOf } from '../../lib/queue';

/** What Claude thinks of it, small enough for a list: fit, value and chance from left to right, as on the card. */
function Rating({ row }: { row: ItemRow }) {
  const points = [row.fit, row.value_score, row.chance];
  if (points.every((n) => n === null)) return null;
  const [fit, value, chance] = points.map((n) => n ?? 'brak');
  return (
    <span className="rating" title={`Ocena Claude: dopasowanie ${fit}, wartość ${value}, szansa ${chance}`}>
      {points.map((n, i) => <i key={i} style={{ '--points': n ?? 0 } as CSSProperties} />)}
      <span className="vh">ocena {fit}, {value}, {chance}. </span>
    </span>
  );
}

interface ProgrammeTileProps { row: ItemRow; today: string; current?: boolean; saving?: boolean; onOpen: () => void }

/** A programme in a list one goes through: what it is, how good, how much, and when the work has to start. */
export function ProgrammeTile({ row, today, current, saving, onOpen }: ProgrammeTileProps) {
  const span = bar(row, today), tone = toneOf(row, today);
  return (
    <button type="button" className="row" data-key={row.key} title={row.title} aria-current={current || undefined} aria-busy={saving || undefined}
            onClick={onOpen}>
      <strong>{row.title}</strong>
      <span className="what"><Rating row={row} /><span className="ellipsis">{[row.kind && capital(row.kind), amount(row)].filter(Boolean).join(', ')}</span></span>
      <span className={`when ${tone}`}>{saving ? 'zapisuję…' : orderText(row, today)}</span>
      {span && <i className={tone} style={{ left: `${span.from}%`, right: `${100 - span.to}%` }} />}
    </button>
  );
}
