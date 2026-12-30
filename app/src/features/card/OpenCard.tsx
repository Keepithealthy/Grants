import type { DecideTo } from '../../lib/contract';
import { CARD_TITLE } from '../../lib/focus';
import type { ScreenProps } from '../shell/screen';
import { DecisionBar } from './DecisionBar';
import { ProgrammeCard } from './ProgrammeCard';

/** The programme from the address. One that does not exist and one the reader may not see get the same answer. */
export function OpenCard({ rows, today, route, isOwner, onDecided }: ScreenProps & { onDecided?: (to: DecideTo) => boolean }) {
  const row = rows.find((r) => r.key === route.key);
  if (!row) return <p className="empty" id={CARD_TITLE} tabIndex={-1}>Nie ma takiego programu w tym projekcie.</p>;
  return (
    <ProgrammeCard project={route.project} row={row} today={today} bar={(
      <DecisionBar key={row.key} project={route.project} row={row} today={today} isOwner={isOwner} onDecided={onDecided} />
    )} />
  );
}
