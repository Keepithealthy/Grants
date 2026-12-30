import { createContext, useCallback, useContext, useEffect, useId, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';

interface Message { text: string; undo?: () => void; stays?: boolean }
interface ToastApi {
  show(text: string, undo?: () => void): void;
  /** Something was not saved. Stays until it is closed or something else happens: seven seconds is too short for that. */
  fail(text: string): void;
}
interface Screen {
  message: Message | null;
  /** An open dialog makes the page behind it unreachable, so the message belongs to the last slot that opened. */
  slot: string | undefined;
  enter(id: string): () => void;
  hold(): void;
  release(): void;
  close(): void;
}

const VISIBLE_MS = 7000;
const Api = createContext<ToastApi | null>(null);
const Shown = createContext<Screen | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [message, setMessage] = useState<Message | null>(null);
  const [slots, setSlots] = useState<string[]>([]);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const hold = useCallback(() => clearTimeout(timer.current), []);
  const release = useCallback(() => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setMessage(null), VISIBLE_MS);
  }, []);
  const close = useCallback(() => { hold(); setMessage(null); }, [hold]);
  const enter = useCallback((id: string) => {
    setSlots((all) => [...all, id]);
    return () => setSlots((all) => all.filter((x) => x !== id));
  }, []);
  useEffect(() => hold, [hold]);

  const api = useMemo<ToastApi>(() => ({
    show(text, undo) { setMessage({ text, undo }); release(); },
    fail(text) { hold(); setMessage({ text, stays: true }); },
  }), [hold, release]);
  const slot = slots.at(-1);
  const shown = useMemo(() => ({ message, slot, enter, hold, release, close }), [message, slot, enter, hold, release, close]);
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
  const { message, slot, enter, hold, release, close } = shown;
  const id = useId();
  useEffect(() => enter(id), [enter, id]);
  const leave = message?.stays ? undefined : release;

  return (
    <div role="status">
      {message && slot === id && (
        <div className="toast" onFocus={hold} onBlur={leave} onMouseEnter={hold} onMouseLeave={leave}>
          <span>{message.text}</span>
          {message.undo && <button type="button" onClick={() => { close(); message.undo?.(); }}>Cofnij</button>}
          {message.stays && <button type="button" onClick={close}>Zamknij</button>}
        </div>
      )}
    </div>
  );
}
