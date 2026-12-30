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

let presses = 0;
for (const press of ['pointerdown', 'keydown']) document.addEventListener(press, () => { presses += 1; }, true);
/**
 * Asked now, answers later whether the person has pressed anything since: whoever has gone on to something else is not to
 * be moved by what has only now been saved.
 */
export function goneOn(): () => boolean {
  const before = presses;
  return () => presses !== before;
}

/** After the screen has been drawn with whatever has just been saved. */
export const afterRender = (move: () => void) => { setTimeout(move); };

/** The open card, or the screen's heading when there is none. */
export const focusScreen = () => (document.getElementById(CARD_TITLE) ? focusCard() : focusHeading());

/** What was pressed may be gone once its result is on the screen. */
export const keepFocus = () => afterRender(() => {
  if (!document.activeElement || document.activeElement === document.body) focusScreen();
});
