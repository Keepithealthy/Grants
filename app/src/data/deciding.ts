/**
 * What happens around a decision on every screen: the message, the way back and the reason when nothing was saved. Lives
 * in the workspace, not on a screen, because "Cofnij" stays in reach after the screen that offered it is gone.
 */
import { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useToast } from '../features/shell/Toast';
import type { Say } from '../features/shell/Toast';
import { ApiError } from '../lib/api';
import type { DecideTo, ItemRow, PersonRow } from '../lib/contract';
import { DOUBLE_CLICK_MS, afterRender, focusScreen, goneOn, keepFocus } from '../lib/focus';
import { decisionText, inline, resultText } from '../lib/queue';
import type { Go, Route } from '../lib/route';
import { useCurrentItems, useDecide } from './grants';
import type { Seen } from './grants';

type Named = Pick<ItemRow, 'key' | 'title'>;
export interface Extra { reason?: string; question?: string; person?: PersonRow }

export interface Deciding {
  /** Resolves after the list has been read again, to whether the decision was saved. */
  decide(rows: (Seen & Pick<ItemRow, 'title' | 'status'>)[], to: DecideTo, extra?: Extra): Promise<boolean>;
  pending: boolean;
  /** Resolves when no decision waits to be saved any more, to whether all that waited were saved. */
  idle(): Promise<boolean>;
  /** Grows when this person brings a programme back, so the queue can show the tab it waits in now. */
  returned: number;
}

const Context = createContext<Deciding | null>(null);
export const DecidingProvider = Context.Provider;

export function useDeciding(): Deciding {
  const value = useContext(Context);
  if (!value) throw new Error('useDeciding poza DecidingProvider');
  return value;
}

/** What to say about programmes sent back to the queue: one whose deadline has passed does not go there. */
function backText(rows: ItemRow[]): string {
  const passed = rows.filter((r) => r.state === 'minal'), waiting = rows.length - passed.length;
  const why = passed.every((r) => r.deadline_on) ? 'termin minął' : 'nabór zamknięty';
  if (rows.length === 1) return passed.length ? `${why}, zostaje w Programach` : 'wraca do oceny';
  return [waiting && `wraca do oceny: ${waiting}`, passed.length && `${why}, zostaje w Programach: ${passed.length}`].filter(Boolean).join(', ');
}

export function useDecidingValue(route: Route, go: Go): Deciding {
  const { decide, undo, pending, idle } = useDecide(route.project);
  const current = useCurrentItems(route.project);
  const toast = useToast();
  const [returned, setReturned] = useState(0);
  const now = useRef(route);
  useEffect(() => { now.current = route; }, [route]);

  return useMemo(() => {
    const { project } = route;

    // By the time an answer comes another programme may be on the screen, so every message names its own.
    const tell = (say: Say, error: unknown, rows: Named[], what: 'zapisane' | 'cofnięte') => {
      if (!(error instanceof ApiError)) throw error;
      const changed = rows.filter((r) => error.keys.includes(r.key)).map((r) => r.title);
      const names = changed.slice(0, 3).join(', ') + (changed.length > 3 ? ` i jeszcze ${changed.length - 3}` : '');
      const [only] = rows;
      say.fail(rows.length === 1 && only ? `${only.title}: ${inline(error.message)}`
        : error.code === 'changed_meanwhile' ? `Nic nie zostało ${what}. Ktoś właśnie zmienił: ${names}.` : error.message);
    };

    async function takeBack(rows: Named[]) {
      const say = toast.begin(), elsewhere = goneOn();
      const taken = undo(rows.map((r) => r.key));
      // Until a double click is over the message has to stay under it.
      await Promise.allSettled([taken, new Promise((over) => setTimeout(over, DOUBLE_CLICK_MS))]);
      try {
        if (await taken === null) return;
      } catch (error) { tell(say, error, rows, 'cofnięte'); keepFocus(); return; }
      const [only] = rows, here = now.current;
      say.show(rows.length === 1 && only ? `${only.title}: cofnięto` : `Cofnięto, programów: ${rows.length}`);
      if (elsewhere()) { keepFocus(); return; }
      setReturned((n) => n + 1);
      if (rows.length === 1 && only && here.view === 'decyzje' && here.project === project) go({ key: only.key }, here.key !== null);
      afterRender(focusScreen);
    }

    return {
      pending,
      idle,
      returned,
      async decide(rows, to, { reason, question, person } = {}) {
        const say = toast.begin(), keys = rows.map((r) => r.key);
        try {
          if (await decide(rows, to, { reason, question, person: person?.id }) === null) return false;
        } catch (error) { tell(say, error, rows, 'zapisane'); keepFocus(); return false; }

        const [only] = rows;
        const stage = rows.every((r) => r.state === 'w_toku' || r.state === 'zakonczone');
        const what = to === 'decyzja' ? backText(current().filter((r) => keys.includes(r.key)))
          : stage ? inline(resultText(to === 'cofnij' ? null : to))
            : inline(decisionText(to === 'cofnij' ? null : to, to === 'nie' ? reason ?? null : person?.name ?? null));
        say.show(rows.length === 1 && only ? `${only.title}: ${what}` : `Zapisano, zaznaczonych: ${rows.length}${to === 'decyzja' ? `, ${what}` : ''}`,
          () => void takeBack(rows));
        if (to === 'decyzja') setReturned((n) => n + 1);
        keepFocus();
        return true;
      },
    };
  }, [route, go, decide, undo, pending, idle, current, toast, returned]);
}
