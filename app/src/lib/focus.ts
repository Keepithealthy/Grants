/** Where the focus goes when what had it disappears. Nobody should have to find their way back from the top of the page. */
const place = (element: HTMLElement | null | undefined) => element?.focus({ preventScroll: true });

export const CARD_TITLE = 'card-title';
export const focusCard = () => place(document.getElementById(CARD_TITLE));
export const focusHeading = () => place(document.querySelector<HTMLElement>('main h1'));
/** What was typed in it before is still there, but chosen: the next letter takes its place. */
export function focusField(field: HTMLInputElement | null) {
  place(field);
  field?.select();
}
export const focusSearch = () => focusField(document.querySelector<HTMLInputElement>('main [type="search"]'));

/** The programme's place in the list behind the card: its row, the heading it is folded away under, or else the screen's own. */
export function focusRow(key: string | null) {
  const row = key && document.querySelector<HTMLElement>(`main :is([data-key="${CSS.escape(key)}"], [data-holds~="${CSS.escape(key)}"])`);
  if (row) row.focus();
  else focusHeading();
}

/** The answer to the first question in the open card, or to the second: what it has opened hands the focus back to it. */
export const focusAnswer = (question: 0 | 1) => place(document.querySelectorAll<HTMLElement>('.dock [aria-pressed="true"]')[question]);

/** Long enough for the second half of a double click, too short to notice. */
export const DOUBLE_CLICK_MS = 400;
/** Until then a message has to stay under the pointer: what is behind it was not meant. */
export const doubleClickOver = () => new Promise<void>((over) => { setTimeout(over, DOUBLE_CLICK_MS); });

let presses = 0;
// The message about what has been saved is not something else to go on to.
const count = ({ target }: Event) => { if (!(target instanceof Element && target.closest('.toast'))) presses += 1; };
for (const press of ['pointerdown', 'keydown']) document.addEventListener(press, count, true);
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
