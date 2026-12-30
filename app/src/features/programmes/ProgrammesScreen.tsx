import { useState } from 'react';
import type { Seen } from '../../data/grants';
import type { ItemRow, State } from '../../lib/contract';
import { STATES } from '../../lib/contract';
import { STATE_PL, amount, byDeadline, capital, deadlineCell, find, kinds, stateText, toneOf } from '../../lib/queue';
import type { Filter } from '../../lib/queue';
import type { ScreenProps } from '../shell/screen';
import { BulkBar } from './BulkBar';

const DOTS: Partial<Record<State, string>> = { zgoda: 'info', pytanie: 'info', w_toku: 'ok' };

/** Taken and finished programmes are decided one by one, with who leads and how it ended. */
const tickable = (row: ItemRow) => row.item_type === 'program' && row.state !== 'w_toku' && row.state !== 'zakonczone';
const same = (seen: Seen | undefined, row: ItemRow) => seen !== undefined && seen.state === row.state
  && seen.decided_at === row.decided_at && seen.deadline_on === row.deadline_on;

export function ProgrammesScreen({ rows, today, go }: ScreenProps) {
  const [filter, setFilter] = useState<Filter>({ text: '', state: '', kind: '' });
  /** What the person saw when they ticked it. A row that has changed since is not ticked any more. */
  const [ticks, setTicks] = useState<ReadonlyMap<string, Seen>>(new Map());

  const found = find(rows, filter).sort(byDeadline(today));
  const free = found.filter(tickable);
  const ticked = free.filter((r) => same(ticks.get(r.key), r));
  const hidden = filter.state ? 0 : find(rows, { ...filter, state: 'odrzucone_claude' }).length;

  // Nobody decides about something they cannot see.
  const show = (next: Partial<Filter>) => { setFilter({ ...filter, ...next }); setTicks(new Map()); };
  const tick = (chosen: ItemRow[]) => setTicks(new Map(chosen.map((r) => [r.key, r])));

  return (
    <>
      <div className="top">
        <h1 tabIndex={-1}>Programy</h1>
        <input type="search" aria-label="Szukaj" placeholder="Szukaj nazwy lub organizatora" value={filter.text}
               onChange={(e) => show({ text: e.target.value })} />
        <select aria-label="Stan" value={filter.state} onChange={(e) => show({ state: e.target.value as State | '' })}>
          <option value="">Każdy stan</option>
          {STATES.map((s) => <option key={s} value={s}>{STATE_PL[s]}</option>)}
        </select>
        <select aria-label="Rodzaj" value={filter.kind} onChange={(e) => show({ kind: e.target.value })}>
          <option value="">Każdy rodzaj</option>
          {[...new Set([...kinds(rows, filter.state), filter.kind])].filter(Boolean).map((k) => <option key={k}>{k}</option>)}
        </select>
        {filter.state && <button type="button" className="a" onClick={() => show({ state: '' })}>Pokaż wszystkie</button>}
        {hidden > 0 && (
          <button type="button" className="a" onClick={() => show({ state: 'odrzucone_claude' })}>Odrzucone przez Claude: {hidden}</button>
        )}
      </div>
      {found.length === 0 ? (
        <div className="empty"><h3>Nic nie znaleźliśmy</h3><p>Zmień słowo albo wybierz inny stan.</p></div>
      ) : (
        <table className="pk">
          <thead>
            <tr>
              <th>
                <label className="ck">
                  <input type="checkbox" aria-label="Zaznacz wszystkie" disabled={free.length === 0}
                         checked={free.length > 0 && ticked.length === free.length}
                         onChange={(e) => tick(e.target.checked ? free : [])} />
                </label>
              </th>
              <th>Program</th><th className="o">Organizator</th><th>Rodzaj i kwota</th><th>Termin</th><th>Stan</th>
            </tr>
          </thead>
          <tbody>
            {found.map((row) => (
              <Line key={row.key} row={row} today={today} ticked={ticked.includes(row)} onOpen={() => go({ key: row.key })}
                    onTick={(on) => tick(on ? [...ticked, row] : ticked.filter((r) => r !== row))} />
            ))}
          </tbody>
        </table>
      )}
      {ticked.length > 0 && <BulkBar ticked={ticked} state={filter.state} onClear={() => setTicks(new Map())} />}
    </>
  );
}

interface LineProps { row: ItemRow; today: string; ticked: boolean; onTick: (on: boolean) => void; onOpen: () => void }

function Line({ row, today, ticked, onTick, onOpen }: LineProps) {
  const what = [row.kind && capital(row.kind), row.item_type === 'program' && amount(row)].filter(Boolean).join(', ');
  const state = stateText(row);
  return (
    <tr>
      <td>
        <label className="ck">
          <input type="checkbox" aria-label={`Zaznacz: ${row.title}`} disabled={!tickable(row)} checked={ticked}
                 onChange={(e) => onTick(e.target.checked)} />
        </label>
      </td>
      <td><button type="button" className="n" data-key={row.key} onClick={onOpen}>{row.title}</button></td>
      <td className="o meta" title={row.operator ?? undefined}>{row.operator}</td>
      <td className="meta" title={what}><span className="cut">{what}</span></td>
      <td className={`nw ${toneOf(row, today)}`}>{row.item_type === 'program' ? deadlineCell(row, today) : '–'}</td>
      <td title={state}><span className={`dot ${(row.state && DOTS[row.state]) ?? ''}`}>{state}</span></td>
    </tr>
  );
}
