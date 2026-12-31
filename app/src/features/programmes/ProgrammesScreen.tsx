import { useRef, useState } from 'react';
import type { Seen } from '../../data/grants';
import type { ItemRow, State } from '../../lib/contract';
import { STATES } from '../../lib/contract';
import { useDraft } from '../../lib/drafts';
import { STATE_PL, amount, byDeadline, capital, find, kinds, stateText } from '../../lib/queue';
import type { Filter } from '../../lib/queue';
import { useWide } from '../../lib/useWide';
import { ListCard } from '../card/ListCard';
import { SearchIcon } from '../shell/icons';
import type { ScreenProps } from '../shell/screen';
import { BulkBar } from './BulkBar';
import { DeadlineCell } from './DeadlineCell';
import { ProgrammeRow } from './ProgrammeRow';

const MARKS: Record<State, string> = {
  ocena: '', zgoda: 'waits', pytanie: 'asks', w_toku: 'taken', zakonczone: 'off', obserwujemy: 'watched', odpuszczone: 'off', nie_dla_nas: 'off',
  odrzucone_claude: 'off', minal: 'off',
};

/** What Claude has turned down stands apart: nobody else has looked at it, so it is not among the others. */
const CHOICES: (State | '')[] = ['', ...STATES.filter((s) => s !== 'odrzucone_claude'), 'odrzucone_claude'];
const nameOf = (state: State | '') => (!state ? 'Wszystkie' : state === 'pytanie' ? 'Pytania' : STATE_PL[state]);

/** Taken and finished programmes are decided one by one, with who leads and how it ended. */
const tickable = (row: ItemRow) => row.item_type === 'program' && row.state !== 'w_toku' && row.state !== 'zakonczone';
const same = (seen: Seen | undefined, row: ItemRow) => seen !== undefined && seen.state === row.state
  && seen.decided_at === row.decided_at && seen.deadline_on === row.deadline_on;

export function ProgrammesScreen(props: ScreenProps) {
  const { rows, today, route, go } = props;
  const wide = useWide();
  // Kept like a text half typed: whoever comes back from another screen finds the list the way they left it.
  const [text, setText] = useDraft(`${route.project} szukaj`);
  const [kind, setKind] = useDraft(`${route.project} rodzaj`);
  const [chosen, setChosen] = useDraft(`${route.project} stan`);
  const state = chosen as State | '', filter: Filter = { text, state, kind }, refused = state === 'odrzucone_claude';
  /** What the person saw when they ticked it. A row that has changed since is not ticked any more. */
  const [ticks, setTicks] = useState<ReadonlyMap<string, Seen>>(new Map());
  const last = useRef<string>(null);

  const found = find(rows, filter).sort(byDeadline(today));
  const free = found.filter(tickable);
  const ticked = new Set(rows.filter((r) => tickable(r) && same(ticks.get(r.key), r)));
  const freeTicked = free.filter((r) => ticked.has(r)).length;
  const count = (s: State | '') => find(rows, { ...filter, state: s }).length;
  const states = CHOICES.filter((s) => !s || s === state || rows.some((r) => r.state === s));
  /** Nobody should have to go through all the states to learn where something is. */
  const elsewhere = found.length ? [] : states.filter((s) => s && count(s) > 0);
  const asked = [text && 'słowo', kind && 'rodzaj'].filter(Boolean).join(' albo ');

  // Searching for one more keeps what is ticked, another state does not: there other decisions can be made.
  const choose = (next: State | '') => { setChosen(next); setTicks(new Map()); };
  function tick(some: ItemRow[], on: boolean) {
    const kept = [...ticked].filter((r) => !some.includes(r));
    setTicks(new Map((on ? [...kept, ...some] : kept).map((r) => [r.key, r])));
  }
  /** With Shift everything between the last one and this one too, as in any list of files. */
  function press(row: ItemRow, on: boolean, shift: boolean) {
    const at = found.indexOf(row), from = shift ? found.findIndex((r) => r.key === last.current) : -1;
    tick(from < 0 ? [row] : found.slice(Math.min(at, from), Math.max(at, from) + 1).filter(tickable), on);
    last.current = row.key;
  }

  return (
    <>
      <div className="head">
        <h1 tabIndex={-1}>Programy</h1>
        <label className="search">
          <SearchIcon />
          <input type="search" aria-label="Szukaj" placeholder="Szukaj nazwy lub organizatora" aria-keyshortcuts="/"
                 value={text} onChange={(e) => setText(e.target.value)} />
          <kbd aria-hidden="true">/</kbd>
        </label>
        {!wide && (
          <select aria-label="Stan" value={state} onChange={(e) => choose(e.target.value as State | '')}>
            {states.map((s) => <option key={s} value={s}>{nameOf(s)}: {count(s)}</option>)}
          </select>
        )}
        <select aria-label="Rodzaj" value={kind} onChange={(e) => setKind(e.target.value)}>
          <option value="">Każdy rodzaj</option>
          {[...new Set([...kinds(rows, state), kind])].filter(Boolean).map((k) => <option key={k}>{k}</option>)}
        </select>
        <p className="vh" role="status">Programów: {found.length}</p>
      </div>
      {wide && (
        <div className="tabs" role="group" aria-label="Stan">
          {states.map((s) => (
            <button key={s} type="button" className={s === 'odrzucone_claude' ? 'apart' : undefined} aria-pressed={s === state}
                    title={s ? undefined : 'Bez odrzuconych przez Claude'} onClick={() => choose(s)}>
              {nameOf(s)} <b>{count(s)}</b>
            </button>
          ))}
        </div>
      )}
      {found.length > 0 && (
        <table className={refused ? 'programmes refused' : 'programmes'}>
          <thead>
            <tr>
              <th>
                <label className="tick">
                  <input type="checkbox" aria-label="Zaznacz wszystkie" disabled={free.length === 0}
                         ref={(box) => { if (box) box.indeterminate = freeTicked > 0 && freeTicked < free.length; }}
                         checked={free.length > 0 && freeTicked === free.length} onChange={(e) => tick(free, e.target.checked)} />
                </label>
              </th>
              <th>Program</th><th>Rodzaj i kwota</th><th>Termin</th><th>{refused ? 'Powód' : 'Stan'}</th>
            </tr>
          </thead>
          <tbody>
            {found.map((row) => (
              <Line key={row.key} row={row} today={today} current={row.key === route.key} ticked={ticked.has(row)}
                    onOpen={() => go({ key: row.key })} onTick={(on, shift) => press(row, on, shift)} />
            ))}
          </tbody>
        </table>
      )}
      {/* "Nothing" would be taken for "we have never seen it", also when it only stands somewhere else. */}
      {found.length === 0 ? (
        <div className="empty">
          <h2>{!asked ? 'Nic tu nie ma' : elsewhere.length ? 'Tu nic nie pasuje' : 'Nic nie znaleźliśmy'}</h2>
          <p>{elsewhere.length ? `${asked ? 'Pasujące programy' : 'Programy'} są w innym stanie:`
            : `${asked && `Zmień ${asked}. `}Nowy program możesz dodać ręcznie.`}</p>
          <p className="ways">
            {elsewhere.map((s) => <button key={s} type="button" className="button" onClick={() => choose(s)}>{nameOf(s)}: {count(s)}</button>)}
          </p>
        </div>
      ) : text && !state && count('odrzucone_claude') > 0 && (
        <p className="more">
          Pasuje też do odrzuconych przez Claude: {count('odrzucone_claude')}.{' '}
          <button type="button" className="link" onClick={() => choose('odrzucone_claude')}>Pokaż</button>
        </p>
      )}
      {ticked.size > 0 && (
        <BulkBar ticked={[...ticked]} hidden={ticked.size - freeTicked} state={state} onClear={() => setTicks(new Map())} />
      )}
      {route.key && <ListCard {...props} programme={route.key} order={found.map((r) => r.key)} />}
    </>
  );
}

/** What may be cut after its second line is there whole for whoever points at it. */
const LongCell = ({ children }: { children: string }) => <td className="meta" title={children}><span className="clamp">{children}</span></td>;

interface LineProps { row: ItemRow; today: string; current: boolean; ticked: boolean; onTick: (on: boolean, shift: boolean) => void; onOpen: () => void }

function Line({ row, today, current, ticked, onTick, onOpen }: LineProps) {
  const what = [row.kind && capital(row.kind), row.item_type === 'program' && amount(row)].filter(Boolean).join(', ');
  const [state, ...notes] = stateText(row).split(', '), note = notes.join(', ');
  return (
    <ProgrammeRow row={row} below={row.operator ?? ''} current={current} ticked={ticked} onOpen={onOpen} before={(
      <td>
        <label className="tick">
          <input type="checkbox" aria-label={`Zaznacz: ${row.title}`} disabled={!tickable(row)} checked={ticked}
                 onChange={(e) => onTick(e.target.checked, (e.nativeEvent as globalThis.MouseEvent).shiftKey)} />
        </label>
      </td>
    )}>
      <LongCell>{what}</LongCell>
      <DeadlineCell row={row} today={today} />
      {row.state === 'odrzucone_claude' ? <LongCell>{capital(row.blocker ?? row.why ?? '')}</LongCell> : (
        <td>
          <span className={`state ${row.state ? MARKS[row.state] : ''}`}>{state}{note && <span className="vh">, </span>}</span>
          {note && <span className="meta">{note}</span>}
        </td>
      )}
    </ProgrammeRow>
  );
}
