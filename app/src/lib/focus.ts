/** Where the focus goes when what had it disappears. Nobody should have to find their way back from the top of the page. */
const place = (element: HTMLElement | null | undefined) => element?.focus({ preventScroll: true });

export const CARD_TITLE = 'card-title';
export const focusCard = () => place(document.getElementById(CARD_TITLE));
export const focusHeading = () => place(document.querySelector<HTMLElement>('main h1'));

/** The programme's place in the list behind the card, or the screen's heading when it is no longer there. */
export function focusRow(key: string | null) {
  const row = key && document.querySelector<HTMLElement>(`main [data-key="${CSS.escape(key)}"]`);
  if (row) row.focus();
  else focusHeading();
}

/** After the screen has been drawn with whatever has just been saved. */
export const afterRender = (move: () => void) => { setTimeout(move); };
