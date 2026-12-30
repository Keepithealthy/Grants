# Design

How the app looks and behaves, and why. Values live in one place, `app/src/styles/tokens.css`; this file says what they are
for. The accepted mock-up (`docs/mockup/`) decides what is on a screen, this file how it is drawn.

## What it is

A tool two or three people sit in for an hour and decide on dozens of programmes. So it is dense, calm and quick to work from
the keyboard: the data is the only thing that stands out.

1. **One question at a time, the answer in the same place.** The decision bar never moves between programmes, and its
   grey ground and dark outlines make it outweigh every field above it.
2. **Say why.** Every order, colour and default explains itself on the screen (a heading, a word beside the colour).
3. **Undo, not "are you sure?".** The only second press is for deciding on more than twenty programmes at once.
4. **Nothing is lost quietly.** A failed save stays on the screen in red; a changed answer is saved only when it differs.
5. **What we know is shown, what we do not know is named.** An empty fact reads *nie podano*, never a blank.

## Colour

White is what you work on, `--canvas` frames it, the dark green menu holds it together. There is one accent, green, for what
can be pressed or is chosen (`--accent-tint` under the pointer, `--accent-soft` when chosen). Three colours mean something and
are used for nothing else:

| colour | meaning |
|---|---|
| red | too little time, past the deadline, a failure |
| amber | start within a week, waits for the owner, what blocks a programme |
| blue | a question is with Claude |

Colour is never the only sign: a word stands beside it, and the state marks differ in shape (ring, half, dot, dash). Text keeps
4.5:1 against its background and lines or marks that carry meaning 3:1.

## Type

Montserrat for everything, Playfair Display 700 only for a programme's name on its card and the few full-page headings. Four
sizes: 12, 13, 15 and 21 px (12.5, 14, 15 and 21 on a phone). Weight, not size, makes the hierarchy: 400 to read, 500 to name,
600 for headings and the figures that decide. Digits are tabular. Running text stays under 68 characters a line.

## Size and space

Controls 28 px, bars 44, rows 44 (34 to 36 where one line is enough). On a phone 38, 48 and 54; on a tablet or a touch laptop 36,
50 and 50. Radius 6 px for what is pressed, 10 for what floats. A line separates, a shadow only lifts what lies over something
else (panel, window, message).

| width | layout |
|---|---|
| from 1024 px | menu on the left; queue and card side by side; a card opened from a list slides in over it |
| 700–1023 | the menu becomes a bar on top; below 900 the tables become small cards |
| under 700 | menu at the bottom, one column, a card takes the whole screen |

The card reacts to its own width, not the window's (container queries): from 720 px the facts stand beside the text, from 1060
the conditions stand in two columns.

## The card, from the top

Why it is worth a look, Claude's rating as a word and three short meters, what blocks it, the next step. Beside it the facts: deadline, work
with a bar of the days left, amount, own contribution, aid. Then who may apply, obligations, what we do not know, opinions and
history. The decision bar stays at the bottom. In a card laid over a list the name moves into the bar on top once its heading has
scrolled away.

## Motion

Motion only answers what a person did, never plays by itself, and never delays the next press. 100 ms for a state, 180 for a row
closing the gap after a decision or a message, 260 for a panel or window. Only `transform`, `opacity` and colours move. With
*reduce motion* set in the system everything happens at once. The one loop is the loading skeleton.

## Feedback

- A saved decision shows what was saved and *Cofnij*. In Decyzje it sits under the queue, covers nothing and stays until the next
  decision; elsewhere it floats for a few seconds and waits while the pointer is on it.
- While something is being saved its button dims but keeps its place and its focus. Rows, counts and messages never shift what is
  about to be pressed.
- A list keeps its filter, ticks and scroll position when a card is closed.
- An emptied queue says what the day's decisions came to.

## Keyboard and touch

Every key is written on its button (`aria-keyshortcuts` and `<kbd>`), the list opens with `?`, and letters can be turned off for
people who dictate. Focus is always visible and lands on what comes next: the new programme's name after a decision, the row after
a card is closed. Nothing needs hovering, and on touch screens the letters disappear.

## Where it comes from

Colours and fonts: Dr Kiwi App Design System. Grammar borrowed from three tools people use all day: Attio (white canvas, one
accent, a column of properties), Linear (dense lists, one key per action), Supabase (quiet frame, green accent). No logo, picture
or text of theirs is used.

To add a screen part: reuse the classes in `controls.css`, take values only from tokens, and write a new token here before using it.
