import { createContext, useCallback, useContext, useEffect, useId, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { AlertIcon, CheckIcon } from './icons';

interface About { title?: string; undo?: () => void; open?: () => void; retry?: () => void; stays?: boolean }
interface Message extends About { id: number; at: number; text: string; undone?: boolean; failed?: boolean }
export interface Say {
  /** `title` names the programme it is about: by now another one may be on the screen. `stays` until somebody closes it. */
  show(text: string, about?: Pick<About, 'title' | 'undo' | 'stays'>): void;
  /** Something was not saved. Stays until it is closed or something else is done: ten seconds is too short for that. */
  fail(text: string, about?: Pick<About, 'title' | 'open' | 'retry'>): void;
}
interface ToastApi {
  /**
   * Called when an action starts. What it says in the end takes the place of what was on the screen by then, and stands
   * beside a failure that came up while it was still being saved: nobody has had the time to read that one.
   */
  begin(): Say;
  /** The same for a decision. Cofnij takes back the last one only, so those before it lose theirs, also while this one is being saved. */
  beginDecision(): Say;
}
/**
 * Where a message may stand; the last of these that is on the screen gets it. `page`: at the foot of the page, when there is
 * nothing better. `bar`: beside the buttons for everything ticked, because they are needed again right after a failure.
 * `panel`: over the open card and never in it, because by then it may be the card of another programme. `queue`: beside the
 * queue, where it covers nothing and may stay until the next decision. `window`: in the window that lies over all of these.
 */
const PLACES = ['page', 'bar', 'panel', 'queue', 'window'] as const;
type Place = (typeof PLACES)[number];
interface Slot { id: string; place: Place }
interface Screen {
  messages: Message[];
  /** An open dialog makes the page behind it unreachable, so of two places of one kind the one that opened last. */
  slot: string | undefined;
  enter(slot: Slot): () => void;
  /** Closes them all: were one to stay, its Cofnij could slide under the second half of a double click. */
  close(): void;
  /** A message stays where it is after its Cofnij, so that the second half of a double click does not reach the page. */
  undo(message: Message): void;
}

const VISIBLE_MS = 10_000;
/** The database takes a decision back for fifteen minutes. */
const UNDO_MS = 14 * 60_000;
const canUndo = (m: Message) => m.undo !== undefined && !m.undone;
const spent = (all: Message[]) => all.map((m) => (canUndo(m) ? { ...m, undone: true } : m));
const Api = createContext<ToastApi | null>(null);
const Shown = createContext<Screen | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [messages, setMessages] = useState<Message[]>([]);
  const last = useRef(0), decisions = useRef(0);
  const [slots, setSlots] = useState<Slot[]>([]);

  const close = useCallback(() => setMessages([]), []);
  const undo = useCallback((message: Message) => {
    setMessages((all) => all.map((m) => (m.id === message.id ? { ...m, undone: true } : m)));
    message.undo?.();
  }, []);
  useEffect(() => {
    const back = messages.find(canUndo);
    if (!back) return;
    const timer = setTimeout(() => setMessages(spent), back.at + UNDO_MS - Date.now());
    return () => clearTimeout(timer);
  }, [messages]);
  const enter = useCallback((slot: Slot) => {
    setSlots((all) => [...all, slot]);
    return () => setSlots((all) => all.filter((x) => x !== slot));
  }, []);

  const api = useMemo<ToastApi>(() => {
    const begin = (): Say => {
      const before = last.current, mine = decisions.current;
      const add = (message: Omit<Message, 'id' | 'at'>) => {
        const id = last.current += 1, at = Date.now();
        setMessages((all) => [...all.filter((m) => m.id > before && (m.failed || message.failed)), { ...message, id, at }]);
      };
      return {
        show: (text, about) => add({ ...about, text, undone: decisions.current !== mine }),
        fail: (text, about) => add({ ...about, text, failed: true, stays: true }),
      };
    };
    return { begin, beginDecision() { decisions.current += 1; setMessages(spent); return begin(); } };
  }, []);
  const slot = PLACES.map((place) => slots.findLast((s) => s.place === place)).findLast(Boolean)?.id;
  const shown = useMemo(() => ({ messages, slot, enter, close, undo }), [messages, slot, enter, close, undo]);
  return <Api.Provider value={api}><Shown.Provider value={shown}>{children}</Shown.Provider></Api.Provider>;
}

export function useToast(): ToastApi {
  const value = useContext(Api);
  if (!value) throw new Error('useToast poza ToastProvider');
  return value;
}

/**
 * Always in the page, also when empty: a screen reader announces only changes in a region it already knows. While it `waits`
 * for what will come of a decision it takes up as much room as that will, so that nothing moves when it comes.
 */
export function ToastSlot({ place, waits: kept = false }: { place: Place; waits?: boolean }) {
  const shown = useContext(Shown);
  if (!shown) throw new Error('ToastSlot poza ToastProvider');
  const { messages, slot, enter, close, undo } = shown;
  const id = useId();
  /** The messages the pointer or the focus is on; new ones start their own time. */
  const [held, setHeld] = useState<Message[] | null>(null);
  useEffect(() => enter({ id, place }), [enter, id, place]);
  const lasting = messages.some((m) => m.stays && !m.undone), here = messages.length > 0 && slot === id;
  const waits = lasting || held === messages || (place === 'queue' && messages.some(canUndo));
  useEffect(() => {
    if (!here || waits) return;
    const timer = setTimeout(close, VISIBLE_MS);
    return () => clearTimeout(timer);
  }, [here, waits, messages, close]);
  const hold = () => setHeld(messages), release = () => setHeld(null);

  return (
    <div role="status" className={`${place}-says`}>
      {(here || kept) && (
        <div className="toast" onFocus={hold} onBlur={release} onMouseEnter={hold} onMouseLeave={release}>
          {here ? messages.map((m) => (
            <p key={m.id} className={m.failed ? 'failed' : undefined}>
              {m.failed ? <AlertIcon /> : <CheckIcon />}
              <span>{m.title && <b>{m.title}: </b>}{m.text}</span>
              {m.undo && (
                <button type="button" aria-disabled={m.undone} aria-keyshortcuts="Control+Z"
                        onClick={() => { if (!m.undone) undo(m); }}>Cofnij</button>
              )}
              {m.retry && <button type="button" onClick={() => { close(); m.retry?.(); }}>Spróbuj ponownie</button>}
              {m.open && <button type="button" onClick={() => { close(); m.open?.(); }}>Otwórz</button>}
              {lasting && m === messages.at(-1) && <button type="button" onClick={close}>Zamknij</button>}
            </p>
          )) : <p />}
        </div>
      )}
    </div>
  );
}
