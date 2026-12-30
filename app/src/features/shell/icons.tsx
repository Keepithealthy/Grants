/** The inline icons of the mock-up. They only repeat the words next to them, so a screen reader skips them. */
import type { ReactNode } from 'react';

function icon(shape: ReactNode) {
  return function Icon() { return <svg viewBox="0 0 24 24" aria-hidden="true">{shape}</svg>; };
}

export const InboxIcon = icon(<>
  <path d="M22 12h-6l-2 3h-4l-2-3H2" />
  <path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z" />
</>);
export const CalendarIcon = icon(<><path d="M8 2v4M16 2v4M3 10h18" /><rect width="18" height="18" x="3" y="4" rx="2" /></>);
export const ProgressIcon = icon(<><circle cx="12" cy="12" r="10" /><path d="m9 12 2 2 4-4" /></>);
export const ListIcon = icon(<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01" />);
export const PlusIcon = icon(<path d="M5 12h14M12 5v14" />);
export const ExternalIcon = icon(<path d="M15 3h6v6M10 14 21 3M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />);
export const BackIcon = icon(<path d="m12 19-7-7 7-7M19 12H5" />);
