/**
 * What happens around a decision on every screen: the message, the way back and the reason when nothing was saved. Lives
 * in the workspace, not on a screen, because "Cofnij" stays in reach after the screen that offered it is gone.
 */
import { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useToast } from '../features/shell/Toast';
import type { Say } from '../features/shell/Toast';
import { ApiError, unanswered } from '../lib/api';
import type { DecideTo, ItemRow, PersonRow } from '../lib/contract';
import { DOUBLE_CLICK_MS, afterRender, focusScreen, goneOn, keepFocus } from '../lib/focus';
import { decisionText, inline, programmes, resultText } from '../lib/queue';
import type { Go, Route } from '../lib/route';
import { useCurrentItems, useDecide } from './grants';
import type { Seen } from './grants';

type Named = Pick<ItemRow, 'key' | 'title'>;
type Before = Seen & Pick<ItemRow, 'title' | 'status'>;
export interface Extra { reason?: string; question?: string; person?: PersonRow }

export interface Deciding {
  /** Resolves after the list has been read again, to whether the decision was saved. */
  decide(rows: Before[], to: DecideTo, extra?: Extra): Promise<boolean>;
  /** Whether a decision about this programme is still on its way to the database. */
  saving(key: string): boolean;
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

/** What a message is about: one programme by its name, more of them by their number. */
const named = ([only, ...others]: Named[]) => (only && others.length === 0 ? only.title : programmes(others.length + 1));

/** What to say about programmes sent back to the queue: one whose deadline has passed does not go there. */
function backText(rows: ItemRow[]): string {
  const passed = rows.filter((r) => r.state === 'minal'), waiting = rows.length - passed.length;
  const why = passed.every((r) => r.deadline_on) ? 'termin minął' : 'nabór jest zamknięty';
  if (!passed.length) return rows.length === 1 ? 'wraca do oceny' : 'z powrotem do oceny';
  return waiting ? `do oceny wraca ${waiting}, w Programach zostaje ${passed.length}, bo ${why}` : `${why}, zostaje w Programach`;
}

/** `me`: the name of whoever decides here, as the list gives it beside a decision. */
export function useDecidingValue(route: Route, go: Go, me: string): Deciding {
  const { decide, undo, saving, pending, idle } = useDecide(route.project);
  const current = useCurrentItems(route.project);
  const toast = useToast();
  const [returned, setReturned] = useState(0);
  const now = useRef(route);
  useEffect(() => { now.current = route; }, [route]);

  return useMemo(() => {
    const { project } = route;

    // By the time an answer comes another programme may be on the screen, so every message names its own.
    const tell = (say: Say, error: unknown, rows: Named[], what: 'zapisane' | 'cofnięte', way: { retry?: () => void; open?: () => void } = {}) => {
      if (!(error instanceof ApiError)) throw error;
      const changed = rows.filter((r) => error.keys.includes(r.key)).map((r) => r.title);
      const names = changed.slice(0, 3).join(', ') + (changed.length > 3 ? ` i jeszcze ${changed.length - 3}` : '');
      const [only] = rows;
      if (rows.length === 1 && only) say.fail(inline(error.message), { title: only.title, ...way });
      else say.fail(error.code === 'changed_meanwhile' ? `Nic nie zostało ${what}. Ktoś właśnie zmienił: ${names}.` : error.message, way);
    };

    /** The database may have done it after all, with only its answer lost on the way. The list has been read again since. */
    const shows = (rows: Before[], done: (now: ItemRow, before: Before) => boolean) => rows.every((r) => (
      current().some((now) => now.key === r.key && done(now, r))));

    /** Opens the one programme again in the queue; null when it was decided elsewhere, or together with others. */
    const reopen = ([only, ...others]: Named[]) => {
      const { view, project: here, key } = now.current;
      return !only || others.length > 0 || view !== 'decyzje' || here !== project ? null
        : () => { go({ key: only.key }, key !== null); afterRender(focusScreen); };
    };

    async function takeBack(rows: Before[]) {
      const say = toast.begin(), elsewhere = goneOn();
      const taken = undo(rows.map((r) => r.key));
      // Until a double click is over the message has to stay under it.
      await Promise.allSettled([taken, new Promise((over) => setTimeout(over, DOUBLE_CLICK_MS))]);
      try {
        if (await taken === null) return;
      } catch (error) {
        if (!shows(rows, (now, before) => now.decided_at === before.decided_at)) {
          tell(say, error, rows, 'cofnięte', { retry: unanswered(error) ? () => void takeBack(rows) : undefined });
          keepFocus();
          return;
        }
      }
      say.show('cofnięto', { title: named(rows) });
      if (elsewhere()) { keepFocus(); return; }
      setReturned((n) => n + 1);
      (reopen(rows) ?? (() => afterRender(focusScreen)))();
    }

    const save: Deciding['decide'] = async (rows, to, extra = {}) => {
      const { reason, question, person } = extra;
      const say = toast.beginDecision(), elsewhere = goneOn(), keys = rows.map((r) => r.key);
      try {
        if (await decide(rows, to, { reason, question, person: person?.id }) === null) return false;
      } catch (error) {
        if (!shows(rows, (now, before) => now.status === to && now.decided_at !== before.decided_at && now.decided_by_name === me)) {
          // In the queue the next programme has already come up. Nobody who has begun with it is taken away from it.
          const back = reopen(rows), begun = elsewhere();
          // Many at once are still ticked, and the buttons for them are still there.
          tell(say, error, rows, 'zapisane', rows.length === 1 && unanswered(error) ? { retry: () => void save(rows, to, extra) }
            : { open: begun && now.current.key !== keys[0] ? back ?? undefined : undefined });
          if (back && !begun) back(); else keepFocus();
          return false;
        }
      }

      const stage = rows.every((r) => r.state === 'w_toku' || r.state === 'zakonczone');
      const what = to === 'decyzja' ? backText(current().filter((r) => keys.includes(r.key)))
        : stage ? inline(resultText(to === 'cofnij' ? null : to))
          : inline(decisionText(to === 'cofnij' ? null : to, to === 'nie' ? reason ?? null : person?.name ?? null));
      say.show(what, { title: named(rows), undo: () => void takeBack(rows), stays: rows.length > 1 });
      if (to === 'decyzja') setReturned((n) => n + 1);
      keepFocus();
      return true;
    };

    return { saving, pending, idle, returned, decide: save };
  }, [route, go, me, decide, undo, saving, pending, idle, current, toast, returned]);
}
