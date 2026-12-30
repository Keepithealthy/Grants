import { useSyncExternalStore } from 'react';

/** From 700 px up the card has room beside the queue; below that it opens over it. */
const wide = window.matchMedia('(min-width:700px)');
const subscribe = (tell: () => void) => {
  wide.addEventListener('change', tell);
  return () => wide.removeEventListener('change', tell);
};

export const useWide = (): boolean => useSyncExternalStore(subscribe, () => wide.matches);
