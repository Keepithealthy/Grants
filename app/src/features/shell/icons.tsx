/** The inline icons. They only repeat the words next to them, so a screen reader skips them. */
import type { ReactNode } from 'react';

function icon(shape: ReactNode) {
  return function Icon() { return <svg viewBox="0 0 24 24" aria-hidden="true">{shape}</svg>; };
}

/** The mark of the app is what it is about: the work, and the day it has to be in. */
export const Mark = () => (
  <svg viewBox="0 0 20 20" aria-hidden="true">
    <rect width="20" height="20" rx="5" fill="#2b8466" />
    <rect x="4" y="8" width="8.5" height="4" rx="2" fill="#bfe6d6" />
    <rect x="14" y="4.5" width="2" height="11" rx="1" fill="#fff" />
  </svg>
);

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
export const UpIcon = icon(<path d="m18 15-6-6-6 6" />);
export const DownIcon = icon(<path d="m6 9 6 6 6-6" />);
export const MoreIcon = icon(<path d="m7 15 5 5 5-5M7 9l5-5 5 5" />);
export const PeopleIcon = icon(<>
  <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8" /><circle cx="9" cy="7" r="4" />
</>);
export const LeaveIcon = icon(<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9" />);
export const KeyboardIcon = icon(<><rect width="20" height="14" x="2" y="5" rx="2" /><path d="M6 9h.01M10 9h.01M14 9h.01M18 9h.01M8 15h8" /></>);
export const SearchIcon = icon(<><circle cx="11" cy="11" r="7" /><path d="m20 20-4-4" /></>);
export const CheckIcon = icon(<path d="m5 13 4.5 4.5L19 7" />);
export const AlertIcon = icon(<path d="M12 8v5M12 16.5v.01M10.3 3.9 2.4 17.5A2 2 0 0 0 4.1 20.5h15.8a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z" />);
