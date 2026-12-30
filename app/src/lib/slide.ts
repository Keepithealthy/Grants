import { useLayoutEffect, useRef } from 'react';
import type { RefObject } from 'react';

const still = window.matchMedia('(prefers-reduced-motion: reduce)');

/** Rows that get another place slide to it: when one goes away, the eye sees which one, and where the rest went. */
export function useSlide(list: RefObject<HTMLElement | null>, order: string) {
  const places = useRef(new Map<string, number>());
  useLayoutEffect(() => {
    const now = new Map<string, number>();
    for (const row of list.current?.querySelectorAll<HTMLElement>('[data-key]') ?? []) {
      const key = row.dataset.key as string, before = places.current.get(key), top = row.offsetTop;
      now.set(key, top);
      if (before === undefined || before === top || still.matches) continue;
      row.animate([{ transform: `translateY(${before - top}px)` }, { transform: 'none' }], { duration: 180, easing: 'cubic-bezier(.2,0,0,1)' });
    }
    places.current = now;
  }, [list, order]);
}
