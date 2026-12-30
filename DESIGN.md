# Design

How the app looks and behaves, and why. Values live in one place, `app/src/styles/tokens.css`; this file says what they are
for. The accepted mock-up (`docs/mockup/`) decides what is on a screen, this file how it is drawn.

## What it is

A tool two or three people sit in for an hour and decide on dozens of programmes. So it is dense, calm and quick to work from
the keyboard: the data is the only thing that stands out.

1. **One question at a time, the answer in the same place.** The decision bar stands at the top of the card, whatever is
   under it, so it never moves between programmes; its grey ground and dark outlines make it outweigh every field.
2. **Say why.** Every order, colour and default explains itself on the screen (a heading, a word beside the colour).
3. **Undo, not "are you sure?".** The only second press is for deciding on more than twenty programmes at once. An answer
   only begun is taken back by *Escape* or by pressing it again, and nothing has been saved by then.
4. **Nothing is lost quietly.** A failed save stays on the screen, says so in words and offers the way on; a changed answer
   is saved only when it differs.
5. **What we know is shown, what we do not know is named.** An empty fact reads *nie podano*, never a blank.

## Colour

White is what you work on, `--canvas` frames it, the dark green menu holds it together. There is one accent, green, for what
can be pressed or is chosen (`--accent-tint` under the pointer, `--accent-soft` when chosen). Three colours mean something and
are used for nothing else:

| colour | meaning |
|---|---|
| red | too little time or past the deadline for what waits or is being prepared, a failure |
| amber | start within a week, waits for the owner, what blocks a programme |
| blue | a question is with Claude |

Colour is never the only sign: a word stands beside it, and the state marks differ in shape (ring, half, dot, dash). Text keeps
4.5:1 against its background and lines or marks that carry meaning 3:1.

## Type

Montserrat for everything, Playfair Display 700 only for a programme's name on its card and the few full-page headings. Four
sizes: 12, 13, 15 and 21 px (12.5, 14, 15 and 21 on a phone). Weight, not size, makes the hierarchy: 400 to read, 500 to name,
600 for headings and the figures that decide. Digits are of one width only where they stand under one another or change while
somebody looks: lists, counts, dates in a column. Running text stays under 72 characters a line.

## Size and space

Controls 28 px, bars 44, rows 44 (30 on Terminy and 36 in W toku, where one line is enough). On a phone 38, 48 and 54; on a
tablet or a touch laptop 36, 50 and 50. Radius 6 px for what is pressed, 10 for what floats. A line separates, a shadow only lifts what lies over something
else (panel, window, message).

| width | layout |
|---|---|
| from 1024 px | menu on the left; queue and card side by side; a card opened from a list slides in over it |
| 700–1023 | the menu becomes a bar on top; below 900 the tables become small cards |
| under 700 | menu at the bottom, one column, a card takes the whole screen, the states of *Programy* are one choice |

The card reacts to its own width, not the window's (container queries): from 620 px it has two columns and both questions stand
in one line, below that the second question comes with the answer to the first. Under 745 px the letters on the buttons go.

## The card, from the top

1. **The decision**, in line with the tabs of the queue. What an answer still needs (a reason, a question, who leads) opens
   under it, and so does what went wrong. On a phone the bar is at the bottom, under the thumb, and opens upwards.
2. **The name** with the operator and the links. In a card laid over a list it moves into the bar on top once its heading
   has scrolled away.
3. **What Claude says**: a sentence, the rating as a word, and three marks out of five.
4. **Two columns**, each as long as it has to be. What programmes are compared by stands first in both, always in the same
   place: when and how much work, beside how much and on what terms. Then what blocks it, the next step and obligations,
   beside who may apply, what we do not know and earlier applications. On a phone the facts of both columns come first.
5. **Opinions and history.**

A row of the queue says in two lines what is needed to choose the next one: the name and the days left, then the kind with
the amount and the day the work has to start.

## Motion

Motion only answers what a person did, never plays by itself, and never delays the next press. 100 ms for a state, 180 for a row
closing the gap after a decision or a message, 260 for a panel or window. Only `transform`, `opacity` and colours move. With
*reduce motion* set in the system everything happens at once. The one loop is the loading skeleton.

## Feedback

- A saved decision shows what was saved and *Cofnij*. Every message has a place of its own and covers nothing: under the queue,
  where it stays until the next decision; as a dark strip at the foot of the other screens, for ten seconds or as long as the
  pointer is on it; beside the buttons that were pressed when it was not saved.
- When nobody has answered, the message offers *Spróbuj ponownie*. When somebody else was faster, it leads to the programme.
- One press is one answer: the second half of a double click is not a press, and what decides at one press about a proposal
  that has just come up by itself waits 0.4 s.
- While something is being saved its button dims but keeps its place and its focus. Rows, counts and messages never shift what is
  about to be pressed.
- A list keeps its filter, ticks and scroll position when a card is closed.
- An emptied queue says what the day's decisions came to. A search that finds nothing says where else it would.
- *Dodaj program* names similar programmes while somebody types.

## Keyboard and touch

Every key is written on its button (`aria-keyshortcuts` and `<kbd>`), the list opens with `?`, and letters can be turned off for
people who dictate. `/` searches from any screen, the arrows go through the queue. Focus is always visible (`--ring`, lighter on a
dark ground) and lands on what comes next: the new programme's name after a decision, the row after a card is closed. Nothing
needs hovering, and on touch screens the letters disappear.

## Where it comes from

Colours and fonts: Dr Kiwi App Design System. Grammar borrowed from three tools people use all day: Attio (white canvas, one
accent, a column of properties), Linear (dense lists, one key per action), Supabase (quiet frame, green accent). No logo, picture
or text of theirs is used.

To add a screen part: reuse the classes in `controls.css`, take values only from tokens, and write a new token here before using it.
A button that decides something is a `Press`, a message has a `ToastSlot` of its own.
