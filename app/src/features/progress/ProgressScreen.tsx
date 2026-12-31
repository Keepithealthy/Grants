import { useFolded } from '../../lib/folded';
import { NOT_GIVEN, byStart, formatDayYear, overdue } from '../../lib/queue';
import type { ItemRow } from '../../lib/contract';
import { ListCard } from '../card/ListCard';
import { DeadlineCell } from '../programmes/DeadlineCell';
import { ProgrammeRow } from '../programmes/ProgrammeRow';
import { Fold } from '../shell/Fold';
import type { ScreenProps } from '../shell/screen';
import { LeadSelect } from './LeadSelect';
import { StageSelect } from './StageSelect';

/** What we take, until there is a result: what is late, then what is being prepared, then what has been filed. */
export function ProgressScreen(props: ScreenProps) {
  const { rows, today, route, go, isOwner } = props;
  const folding = useFolded(`${route.project} w toku`);
  const taken = rows.filter((r) => r.state === 'w_toku').sort(byStart(today));
  const late = taken.filter((r) => overdue(r, today));
  const parts: [string, ItemRow[]][] = [
    ['Po terminie', late],
    ['W przygotowaniu', taken.filter((r) => r.status === 'przygotowanie' && !late.includes(r))],
    ['Złożone, czekamy na wynik', taken.filter((r) => r.status !== 'przygotowanie')],
  ];
  const keys = (some: typeof parts) => some.flatMap(([, rows]) => rows.map((r) => r.key));
  return (
    <>
      <div className="head"><h1 tabIndex={-1}>W toku</h1></div>
      {taken.length === 0 ? (
        <div className="empty"><h2>Jeszcze nic nie bierzemy</h2><p>Program pojawi się tu, gdy Jan wybierze „Bierzemy”.</p></div>
      ) : (
        <table className="taken">
          <thead><tr><th>Program</th><th>Prowadzi</th><th>Etap</th><th>Termin</th><th>Następny krok</th></tr></thead>
          {parts.map(([name, some]) => some.length > 0 && (
            <tbody key={name}>
              <tr className={some === late ? 'part late' : 'part'}>
                <th colSpan={5} scope="rowgroup"><Fold name={name} rows={some} folding={folding} open={route.key} /></th>
              </tr>
              {!folding.isFolded(name) && some.map((row) => (
                <ProgrammeRow key={row.key} row={row} current={row.key === route.key} onOpen={() => go({ key: row.key })}
                              below={[row.submitted_on && `złożone ${formatDayYear(row.submitted_on)}`, row.operator].filter(Boolean).join(', ')}>
                  <td><LeadSelect project={route.project} row={row} isOwner={isOwner} /></td>
                  <td><StageSelect row={row} isOwner={isOwner} label={`Etap: ${row.title}`} /></td>
                  <DeadlineCell row={row} today={today} />
                  {row.next_step ? <td><span className="clamp" title={row.next_step}>{row.next_step}</span></td> : <td className="none">{NOT_GIVEN}</td>}
                </ProgrammeRow>
              ))}
            </tbody>
          ))}
        </table>
      )}
      {route.key && <ListCard {...props} programme={route.key} order={keys(parts)} away={keys(parts.filter(([name]) => folding.isFolded(name)))} />}
    </>
  );
}
