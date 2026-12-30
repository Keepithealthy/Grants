import { createContext, useCallback, useContext, useEffect, useId, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';

interface Message { id: number; text: string; undo?: () => void; undone?: boolean; stays?: boolean }
export interface Say {
  show(text: string, undo?: () => void): void;
  /** Something was not saved. Stays until it is closed or something else is done: seven seconds is too short for that. */
  fail(text: string): void;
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
  hold(): void;
  release(): void;
  /** Closes them all: were one to stay, its Cofnij could slide under the second half of a double click. */
  close(): void;
  /** A message stays where it is after its Cofnij, so that the second half of a double click does not reach the page. */
  undo(message: Message): void;
}

const VISIBLE_MS = 7000;
const Api = createContext<ToastApi | null>(null);
const Shown = createContext<Screen | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [messages, setMessages] = useState<Message[]>([]);
  const last = useRef(0);
  const [slots, setSlots] = useState<string[]>([]);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const hold = useCallback(() => clearTimeout(timer.current), []);
  const close = useCallback(() => setMessages([]), []);
  const release = useCallback(() => {
    clearTimeout(timer.current);
    timer.current = setTimeout(close, VISIBLE_MS);
  }, [close]);
  const undo = useCallback((message: Message) => {
    setMessages((all) => all.map((m) => (m.id === message.id ? { ...m, undone: true } : m)));
    message.undo?.();
  }, []);
  const enter = useCallback((id: string) => {
    setSlots((all) => [...all, id]);
    return () => setSlots((all) => all.filter((x) => x !== id));
  }, []);
  const lasting = messages.some((m) => m.stays);
  useEffect(() => {
    if (messages.length > 0 && !lasting) release();
    return hold;
  }, [messages, lasting, hold, release]);

  const api = useMemo<ToastApi>(() => ({
    begin() {
      const before = last.current;
      const add = (message: Omit<Message, 'id'>) => {
        const id = last.current += 1;
        setMessages((all) => [...all.filter((m) => m.id > before && (m.stays || message.stays)), { ...message, id }]);
      };
      return { show: (text, undo) => add({ text, undo }), fail: (text) => add({ text, stays: true }) };
    },
  }), []);
  const slot = slots.at(-1);
  const shown = useMemo(() => ({ messages, slot, enter, hold, release, close, undo }), [messages, slot, enter, hold, release, close, undo]);
  return <Api.Provider value={api}><Shown.Provider value={shown}>{children}</Shown.Provider></Api.Provider>;
}

export function useToast(): ToastApi {
  const value = useContext(Api);
  if (!value) throw new Error('useToast poza ToastProvider');
  return value;
}

/** Always in the page, also when empty: a screen reader announces only changes in a region it already knows. */
export function ToastSlot() {
  const shown = useContext(Shown);
  if (!shown) throw new Error('ToastSlot poza ToastProvider');
  const { messages, slot, enter, hold, release, close, undo } = shown;
  const id = useId();
  useEffect(() => enter(id), [enter, id]);
  const lasting = messages.some((m) => m.stays);
  const leave = lasting ? undefined : release;

  return (
    <div role="status">
      {messages.length > 0 && slot === id && (
        <div className="toast" onFocus={hold} onBlur={leave} onMouseEnter={hold} onMouseLeave={leave}>
          {messages.map((m) => (
            <p key={m.id}>
              <span>{m.text}</span>
              {m.undo && <button type="button" aria-disabled={m.undone} onClick={() => { if (!m.undone) undo(m); }}>Cofnij</button>}
              {lasting && m === messages.at(-1) && <button type="button" onClick={close}>Zamknij</button>}
            </p>
          ))}
        </div>
      )}
    </div>
  );
}
