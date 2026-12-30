import { createContext, useCallback, useContext, useEffect, useId, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { AlertIcon, CheckIcon } from './icons';

interface About { title?: string; undo?: () => void; open?: () => void; stays?: boolean }
interface Message extends About { id: number; text: string; undone?: boolean; failed?: boolean }
export interface Say {
  /** `title` names the programme it is about: by now another one may be on the screen. `stays` until somebody closes it. */
  show(text: string, about?: Pick<About, 'title' | 'undo' | 'stays'>): void;
  /** Something was not saved. Stays until it is closed or something else is done: ten seconds is too short for that. */
  fail(text: string, about?: Pick<About, 'title' | 'open'>): void;
}
interface ToastApi {
  /**
   * Called when an action starts. What it says in the end takes the place of what was on the screen by then, and stands
   * beside a failure that came up while it was still being saved: nobody has had the time to read that one.
   */
  begin(): Say;
}
interface Screen {
  messages: Message[];
  /** An open dialog makes the page behind it unreachable, so the message belongs to the last slot that opened. */
  slot: string | undefined;
  enter(id: string): () => void;
  /** Closes them all: were one to stay, its Cofnij could slide under the second half of a double click. */
  close(): void;
  /** A message stays where it is after its Cofnij, so that the second half of a double click does not reach the page. */
  undo(message: Message): void;
}

const VISIBLE_MS = 10_000;
/** The database takes a decision back for fifteen minutes. */
const UNDO_MS = 14 * 60_000;
const Api = createContext<ToastApi | null>(null);
const Shown = createContext<Screen | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [messages, setMessages] = useState<Message[]>([]);
  const last = useRef(0);
  const [slots, setSlots] = useState<string[]>([]);

  const close = useCallback(() => setMessages([]), []);
  const undo = useCallback((message: Message) => {
    setMessages((all) => all.map((m) => (m.id === message.id ? { ...m, undone: true } : m)));
    message.undo?.();
  }, []);
  const enter = useCallback((id: string) => {
    setSlots((all) => [...all, id]);
    return () => setSlots((all) => all.filter((x) => x !== id));
  }, []);

  const api = useMemo<ToastApi>(() => ({
    begin() {
      const before = last.current;
      const add = (message: Omit<Message, 'id'>) => {
        const id = last.current += 1;
        setMessages((all) => [...all.filter((m) => m.id > before && (m.failed || message.failed)), { ...message, id }]);
      };
      return { show: (text, about) => add({ ...about, text }), fail: (text, about) => add({ ...about, text, failed: true, stays: true }) };
    },
  }), []);
  const slot = slots.at(-1);
  const shown = useMemo(() => ({ messages, slot, enter, close, undo }), [messages, slot, enter, close, undo]);
  return <Api.Provider value={api}><Shown.Provider value={shown}>{children}</Shown.Provider></Api.Provider>;
}

export function useToast(): ToastApi {
  const value = useContext(Api);
  if (!value) throw new Error('useToast poza ToastProvider');
  return value;
}

/**
 * Always in the page, also when empty: a screen reader announces only changes in a region it already knows. `docked` has a
 * place of its own and covers nothing, so there the way back stays until the next decision.
 */
export function ToastSlot({ docked }: { docked?: boolean }) {
  const shown = useContext(Shown);
  if (!shown) throw new Error('ToastSlot poza ToastProvider');
  const { messages, slot, enter, close, undo } = shown;
  const id = useId();
  /** The messages the pointer or the focus is on; new ones start their own time. */
  const [held, setHeld] = useState<Message[] | null>(null);
  useEffect(() => enter(id), [enter, id]);
  const lasting = messages.some((m) => m.stays && !m.undone), here = messages.length > 0 && slot === id;
  const time = docked && messages.some((m) => m.undo && !m.undone) ? UNDO_MS : VISIBLE_MS;
  useEffect(() => {
    if (!here || lasting || held === messages) return;
    const timer = setTimeout(close, time);
    return () => clearTimeout(timer);
  }, [here, lasting, held, messages, time, close]);
  const hold = () => setHeld(messages), release = () => setHeld(null);

  return (
    <div role="status" className={docked ? 'docked' : undefined}>
      {here && (
        <div className="toast" onFocus={hold} onBlur={release} onMouseEnter={hold} onMouseLeave={release}>
          {messages.map((m) => (
            <p key={m.id} className={m.failed ? 'failed' : undefined}>
              {m.failed ? <AlertIcon /> : <CheckIcon />}
              <span>{m.title && <b>{m.title}: </b>}{m.text}</span>
              {m.undo && (
                <button type="button" aria-disabled={m.undone} aria-keyshortcuts="Control+Z"
                        onClick={() => { if (!m.undone) undo(m); }}>Cofnij</button>
              )}
              {m.open && <button type="button" onClick={() => { close(); m.open?.(); }}>Otwórz</button>}
              {lasting && m === messages.at(-1) && <button type="button" onClick={close}>Zamknij</button>}
            </p>
          ))}
        </div>
      )}
    </div>
  );
}
