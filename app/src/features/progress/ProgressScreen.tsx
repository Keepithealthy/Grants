import { byStart, deadlineCell, toneOf } from '../../lib/queue';
import type { ScreenProps } from '../shell/screen';
import { LeadSelect } from './LeadSelect';
import { StageSelect } from './StageSelect';

/** What we take, until there is a result: preparation first. */
export function ProgressScreen({ rows, today, route, go, isOwner }: ScreenProps) {
  const inPreparation = (status: string | null) => (status === 'przygotowanie' ? 0 : 1);
  const taken = rows.filter((r) => r.state === 'w_toku')
    .sort((a, b) => inPreparation(a.status) - inPreparation(b.status) || byStart(today)(a, b));
  return (
    <>
      <div className="top"><h1 className="keep" tabIndex={-1}>W toku</h1></div>
      {taken.length === 0 ? (
        <div className="empty"><h3>Jeszcze nic nie bierzemy</h3><p>Program pojawi się tu, gdy Jan wybierze „Bierzemy”.</p></div>
      ) : (
        <table className="wt">
          <thead><tr><th>Program</th><th>Prowadzi</th><th>Etap</th><th>Termin</th><th>Następny krok</th></tr></thead>
          <tbody>
            {taken.map((row) => (
              <tr key={row.key}>
                <td><button type="button" className="n" data-key={row.key} onClick={() => go({ key: row.key })}>{row.title}</button></td>
                <td><LeadSelect project={route.project} row={row} isOwner={isOwner} /></td>
                <td><StageSelect row={row} isOwner={isOwner} label={`Etap: ${row.title}`} /></td>
                {row.item_type === 'program' ? <td className={`nw ${toneOf(row, today)}`}>{deadlineCell(row, today)}</td> : <td className="none">–</td>}
                {row.next_step ? <td>{row.next_step}</td> : <td className="none">–</td>}
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  );
}
