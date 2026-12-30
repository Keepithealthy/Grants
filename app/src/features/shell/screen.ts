import type { ItemRow } from '../../lib/contract';
import type { Go, Route } from '../../lib/route';

/** What every screen gets. The rows are all of one project, already loaded. */
export interface ScreenProps {
  rows: ItemRow[];
  /** 'YYYY-MM-DD' in Warsaw. */
  today: string;
  route: Route;
  go: Go;
  /** The id of the person who is signed in. */
  me: string;
  isOwner: boolean;
}
