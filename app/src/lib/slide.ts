import { useLayoutEffect, useRef } from 'react';
import type { RefObject } from 'react';

const still = window.matchMedia('(prefers-reduced-motion: reduce)');

/**
 * Rows that get another place in the `order` slide to it: when one goes away, the eye sees which one, and where the rest
 * went. What moves because a part has been `folded` away does not: the person has just done that, and it may be a long way.
 */
export function useSlide(list: RefObject<HTMLElement | null>, order: string, folded: string) {
  const places = useRef(new Map<string, number>()), last = useRef(order);
  useLayoutEffect(() => {
    const now = new Map<string, number>(), same = last.current === order;
    for (const row of list.current?.querySelectorAll<HTMLElement>('[data-key]') ?? []) {
      const key = row.dataset.key as string, before = places.current.get(key), top = row.offsetTop;
      now.set(key, top);
      if (same || before === undefined || before === top || still.matches) continue;
      row.animate([{ transform: `translateY(${before - top}px)` }, { transform: 'none' }], { duration: 180, easing: 'cubic-bezier(.2,0,0,1)' });
    }
    places.current = now;
    last.current = order;
  }, [list, order, folded]);
}
