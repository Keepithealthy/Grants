import type { ItemRow, State } from '../../lib/contract';
import { bar, months } from '../../lib/axis';
import { GROUP_PL, byStart, deadlineLong, formatDay, groupOf, startText, toneOf } from '../../lib/queue';
import type { ScreenProps } from '../shell/screen';

const WAITING: State[] = ['ocena', 'zgoda', 'pytanie'];

/** What has to happen in the next ninety days, and what has no date to put on the axis. */
export function DeadlinesScreen({ rows, today, go }: ScreenProps) {
  const lines = months(today);
  const open = (key: string) => () => go({ key });
  const dated = (states: State[]) => rows
    .filter((r) => r.state && states.includes(r.state) && bar(r, today))
    .sort((a, b) => (a.deadline_on ?? '').localeCompare(b.deadline_on ?? '') || byStart(today)(a, b));
  // Only what still waits for somebody: a filed application has no deadline any more, and that is fine.
  const undated = rows.filter((r) => r.item_type === 'program' && !r.deadline_on
    && ((r.state && WAITING.includes(r.state)) || r.status === 'przygotowanie')).sort(byStart(today));

  const parts: [string, ItemRow[]][] = [['W toku', dated(['w_toku'])], ['Czekają na decyzję', dated(WAITING)]];
  const lists = (['ciagly', 'nieznany', 'zamkniete'] as const)
    .map((group): [string, ItemRow[]] => [GROUP_PL[group], undated.filter((r) => groupOf(r, today) === group)]);
  const nothing = parts.every(([, programmes]) => programmes.length === 0);

  return (
    <>
      <div className="top">
        <h1 className="keep" tabIndex={-1}>Terminy</h1>
        <p className="meta">Pasek to czas na przygotowanie, kreska to termin naboru</p>
      </div>
      <div className="pad g">
        {nothing ? <p className="empty">Nic nie ma terminu w ciągu 90 dni.</p> : (
          <div className="tl axis" aria-hidden="true">
            <span /><span /><span />
            <div className="ax">
              {lines.map((m) => (
                <span key={m.label} style={m.before ? { right: `${100 - m.at}%` } : { left: `${m.at}%` }}>
                  {m.label.slice(0, 3)}<span className={m.before ? 'rest' : undefined}>{m.label.slice(3)}</span>
                </span>
              ))}
            </div>
          </div>
        )}
        {parts.map(([name, programmes]) => programmes.length > 0 && (
          <section key={name} aria-label={name}>
            <h2 className="gh">{name}</h2>
            {programmes.map((r) => <Line key={r.key} row={r} today={today} lines={lines} onOpen={open(r.key)} />)}
          </section>
        ))}
        {lists.map(([name, programmes]) => programmes.length > 0 && (
          <section key={name} aria-label={name}>
            <h2 className="gh">{name}</h2>
            <p className="names">
              {programmes.map((r) => <button key={r.key} type="button" className="a" data-key={r.key} onClick={open(r.key)}>{r.title}</button>)}
            </p>
          </section>
        ))}
      </div>
    </>
  );
}

function Line({ row, today, lines, onOpen }: { row: ItemRow; today: string; lines: { at: number }[]; onOpen: () => void }) {
  const span = bar(row, today), tone = toneOf(row, today), day = formatDay(row.deadline_on);
  const start = startText(row, today) || deadlineLong(row, today);
  if (!span) return null;
  return (
    <button type="button" className="tl" data-key={row.key} onClick={onOpen}
            aria-label={`${row.title}, termin ${day}, ${start}`}>
      <strong title={row.title}>{row.title}</strong>
      <span className="day">{day}</span>
      <span className={`meta ${tone}`}>{start}</span>
      <span className="tk">
        {lines.map((m) => <em key={m.at} style={{ left: `${m.at}%` }} />)}
        {span.to > span.from && <i className={tone} style={{ left: `${span.from}%`, width: `${span.to - span.from}%` }} />}
        <b style={{ left: `calc(${span.to}% - 2px)` }} />
      </span>
    </button>
  );
}
