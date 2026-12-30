import type { ReactNode } from 'react';
import { CARD_TITLE } from '../../lib/focus';
import type { ScreenProps } from '../shell/screen';
import { ProgrammeCard } from './ProgrammeCard';

/** The programme from the address. One that does not exist and one the reader may not see get the same answer. */
export function OpenCard({ rows, today, route, bar }: ScreenProps & { bar?: ReactNode }) {
  const row = rows.find((r) => r.key === route.key);
  if (!row) return <p className="empty" id={CARD_TITLE} tabIndex={-1}>Nie ma takiego programu w tym projekcie.</p>;
  return <ProgrammeCard project={route.project} row={row} today={today} bar={bar} />;
}
