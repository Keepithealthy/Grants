import type { ReactNode } from 'react';
import type { ItemRow } from '../../lib/contract';
import { bar, months } from '../../lib/axis';
import { useFolded } from '../../lib/folded';
import { GROUP_PL, WAITING, byStart, deadlineLong, formatDay, groupOf, overdue, startText, toneOf } from '../../lib/queue';
import { formatRoute } from '../../lib/route';
import { ListCard } from '../card/ListCard';
import { ProgrammeTile } from '../programmes/ProgrammeTile';
import { Fold } from '../shell/Fold';
import type { ScreenProps } from '../shell/screen';

const LATE = 'Po terminie', TAKEN = 'W toku';

/** What has to happen in the next ninety days on one axis, and under it whatever has no place there. */
export function DeadlinesScreen(props: ScreenProps) {
  const { rows, today, route, go } = props;
  const lines = months(today);
  const folding = useFolded(`${route.project} terminy`);
  const byDay = (a: ItemRow, b: ItemRow) => (a.deadline_on ?? '').localeCompare(b.deadline_on ?? '') || byStart(today)(a, b);

  // Everything somebody still has to do something about. A filed application has no deadline any more, and that is fine.
  const live = rows.filter((r) => (r.item_type === 'program' || r.deadline_on) && (r.state === 'w_toku' || WAITING.includes(r.state)));
  const late = live.filter((r) => overdue(r, today)), ahead = live.filter((r) => !overdue(r, today));
  const near = ahead.filter((r) => bar(r, today)).sort(byDay);
  const rest = ahead.filter((r) => !bar(r, today) && r.status !== 'zlozone').sort(byStart(today));

  const parts: [string, ItemRow[]][] = [
    [LATE, late.sort(byDay)],
    [TAKEN, near.filter((r) => r.state === 'w_toku')],
    ['Czekają na decyzję', near.filter((r) => r.state !== 'w_toku')],
  ];
  const lists: [string, ItemRow[]][] = [
    ['Termin za ponad 90 dni', rest.filter((r) => r.deadline_on)],
    ...(['ciagly', 'nieznany', 'zamkniete'] as const).map((group): [string, ItemRow[]] =>
      [GROUP_PL[group], rest.filter((r) => !r.deadline_on && groupOf(r, today) === group)]),
  ];
  const all = [...parts, ...lists], keys = (some: typeof all) => some.flatMap(([, rows]) => rows.map((r) => r.key));
  const nothing = parts.every(([, some]) => some.length === 0);
  /** Applications come from a sheet that hardly ever has a deadline: without a word about them this would seem to be all. */
  const undated = rows.filter((r) => r.item_type === 'zgloszenie' && r.status === 'przygotowanie' && !r.deadline_on).length;
  const open = (key: string) => () => go({ key });
  const part = ([name, some]: [string, ItemRow[]], content: ReactNode) => {
    const more = name === TAKEN && undated > 0;
    return (some.length > 0 || more) && (
      <section key={name} aria-label={name}>
        <h2 className={name === LATE ? 'part late' : 'part'}><Fold name={name} rows={some} folding={folding} open={route.key} /></h2>
        {!folding.isFolded(name) && content}
        {more && !folding.isFolded(name) && <p className="undated"><a className="link" href={formatRoute({ project: route.project, view: 'w-toku', key: null })}>Bez terminu: {undated}</a></p>}
      </section>
    );
  };

  return (
    <>
      <div className="head">
        <h1 tabIndex={-1}>Terminy</h1>
        <p className="meta legend"><i className="sample" aria-hidden="true" /><span>czas na przygotowanie<span className="long">, do dnia naboru</span></span></p>
      </div>
      <div className="timeline">
        {nothing ? <p className="empty">Nic nie ma terminu w ciągu 90 dni.</p> : (
          <div className="line axis" aria-hidden="true">
            <div className="ax">
              <span className={(lines[0]?.at ?? 100) > 9 ? 'now' : 'now tight'}>dziś</span>
              {lines.map((m) => (
                <span key={m.label} style={m.before ? { right: `${100 - m.at}%` } : { left: `${m.at}%` }}>
                  {m.label.slice(0, 3)}<span className="long">{m.label.slice(3)}</span>
                </span>
              ))}
            </div>
          </div>
        )}
        {parts.map((p) => part(p, p[1].map((r) => (
          <Line key={r.key} row={r} today={today} lines={lines} current={r.key === route.key} onOpen={open(r.key)} />
        ))))}
        {lists.map((l) => part(l, (
          <div className="tiles">
            {l[1].map((r) => <ProgrammeTile key={r.key} row={r} today={today} current={r.key === route.key} onOpen={open(r.key)} />)}
          </div>
        )))}
      </div>
      {route.key && <ListCard {...props} programme={route.key} order={keys(all)} away={keys(all.filter(([name]) => folding.isFolded(name)))} />}
    </>
  );
}

interface LineProps { row: ItemRow; today: string; lines: { at: number }[]; current: boolean; onOpen: () => void }

function Line({ row, today, lines, current, onOpen }: LineProps) {
  const span = bar(row, today), tone = toneOf(row, today);
  return (
    <button type="button" className="line" data-key={row.key} aria-current={current || undefined} onClick={onOpen}>
      <strong title={row.title}>{row.title}</strong>
      <span className="day"><span className="vh">termin </span>{formatDay(row.deadline_on) || '–'}</span>
      <span className={`meta ${tone}`}>{startText(row, today) || deadlineLong(row, today)}</span>
      <span className="track">
        {lines.map((m) => <em key={m.at} style={{ left: `${m.at}%` }} />)}
        {span && span.to > span.from && <i className={tone} style={{ left: `${span.from}%`, width: `${span.to - span.from}%` }} />}
        {span && <b style={{ left: `${span.to}%` }} />}
      </span>
    </button>
  );
}
