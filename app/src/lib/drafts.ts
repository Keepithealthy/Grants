/**
 * Text somebody has begun to type, kept outside the screen: a refresh, a colleague's decision, closing the card or an
 * expired session must not take it away. It lives as long as the page does.
 */
import { useCallback, useState } from 'react';

const drafts = new Map<string, string>();
export const clearDrafts = () => drafts.clear();

/**
 * The text, a way to change it and a way to forget it. Told what has been saved, it keeps a text that has changed since.
 * One id must belong to one mounted field.
 */
export function useDraft(id: string, initial = ''): [string, (text: string) => void, (saved?: string) => void] {
  const [text, setText] = useState(() => drafts.get(id) ?? initial);
  const change = useCallback((next: string) => { drafts.set(id, next); setText(next); }, [id]);
  const forget = useCallback((saved?: string) => {
    if (saved !== undefined && (drafts.get(id) ?? initial).trim() !== saved) return;
    drafts.delete(id);
    setText(initial);
  }, [id, initial]);
  return [text, change, forget];
}
