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
4. **Nothing is lost quietly.** A failed save stays on the screen, says in words that nothing was saved and offers the way
   on. When only the answer got lost, the list is read again first, and it tells which of the two happened.
5. **What we know is shown, what we do not know is named.** An empty fact reads *nie podano*, in the same words everywhere.
   Only the deadline of what is already filed or finished stays empty: it does not matter any more.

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
somebody looks: lists, counts, dates in a column. Words side by side stand on one baseline, whatever their size. Running text
stays under 72 characters a line. In what Claude writes no line ends with a number torn from what it counts, or with a word of
one letter.

## Size and space

Controls 28 px, bars 44, rows 44 (30 on Terminy and 36 in W toku, where one line is enough), the heading of a part of a list 32.
On a phone 38, 48, 54 and 38; on a tablet or a touch laptop 36, 50, 50 and 36. Radius 6 px for what is pressed, 10 for what
floats. A line separates, a shadow only lifts what lies over something else (panel, window, message).

| width | layout |
|---|---|
| from 1024 px | menu on the left; queue and card side by side; a card opened from a list slides in over it |
| 700–1023 | the menu becomes a bar on top; below 900 the tables become small cards |
| under 700 | menu at the bottom, one column, a card takes the whole screen, the states of *Programy* are one choice |

The card reacts to its own width, not the window's (container queries): from 650 px it has two columns and both questions stand
in one line, below that the second question comes with the answer to the first. Under 820 px the buttons stand closer, under 740
their letters go; what a question asks is written at every width. Filters that do not fit in one line take two, so that none
of them waits out of sight. Where scrollbars take up room, that room is always kept: nothing gets narrower by getting longer.

## The card, from the top

1. **The decision**, in line with the tabs of the queue. What an answer still needs (a reason, a question, who leads) opens
   under it. On a phone the bar is at the bottom, under the thumb, and opens upwards, so that *Tak* stays where it is.
2. **The name** with the operator and the links. In a card laid over a list it moves into the bar on top once its heading
   has scrolled away.
3. **What Claude says**: a sentence, and beside it the rating as a word with three marks out of five.
4. **Two columns**, the same two as above, each as long as it has to be. What programmes are compared by stands first in both,
   always in the same place: when and how much work, beside how much and on what terms. The work is Claude's estimate and says so:
   *Praca (szac.)*. Then what blocks it, the next step and obligations, beside who may apply, what we do not know and earlier
   applications. On a phone the facts of both columns come first.
5. **Opinions and history.**

A row of the queue says in two lines what is needed to choose the next one: the name and the days left, then the kind with
the amount and the day the work has to start. A day more than 300 days away has its year. In Programy and W toku a long name
takes a second line instead of being cut: it is what one looks for there. What Claude turned down says why, not in what state it
is: that would be the same in every row.

## The parts of a list

Every part of the queue, of Terminy and of W toku begins with a band across the whole list (`--band`): darker than anything
beside it and with a gap above, so that the eye finds the next part at once. It names the part, counts what is in it, and says
what the order goes by where the rows do not show it. *Po terminie* is red. In the queue the band stays on top while its rows
go by under it.

The band is also what folds its part away. The name and the count stay, and a line on its left says that the open programme is
in there. A band stuck to the top stays there when its rows go, so that a second press takes it back; only at the very end of a
list it comes down with it. The browser remembers what is folded away, for each list on its own. Whoever goes from programme to
programme passes over it; when nothing else is left to decide on, the next part comes back by itself, and after the last one the
topmost.

## Motion

Motion only answers what a person did, never plays by itself, and never delays the next press. 100 ms for a state, 180 for a row
closing the gap after a decision or a message, 260 for a panel or window. The rows of a part folded away are gone at once: they
may have a long way to go. Only `transform`, `opacity` and colours move. With *reduce motion* set in the system everything happens
at once. The one loop is the loading skeleton.

## Feedback

- A saved decision shows what was saved and *Cofnij*, and so does a new leader or a programme just added. Every message has a
  place of its own and covers nothing: under the queue, where it stays until the next decision; in the bar above a card laid over
  a list, never in the card, which may be about another programme by then; beside the buttons for everything ticked; at the
  foot of an open window; as a dark strip at the foot of the other screens, for ten seconds or as long as the pointer is on it.
- When nobody has answered, the message offers *Spróbuj ponownie*. When somebody else was faster, it leads to the programme.
- One press is one answer: the second half of a double click is not a press, and what decides at one press about a proposal
  that has just come up by itself waits 0.4 s.
- While something is being saved its button dims but keeps its place and its focus. Rows, counts and messages never shift what is
  about to be pressed or read: on a phone the strip for the message is there from the moment the next programme comes.
- A list keeps its filter, ticks and scroll position when a card is closed, and *Cofnij* brings the ticks back as well: often
  only the reason was wrong. *Decyzje* opened again goes on with the programme last open; pressed once more, it starts from the top.
- What cannot be saved is said while it is typed, and nothing typed is cut off.
- An emptied queue says what the day's decisions came to, and leads the owner on to the proposals that wait for them. A search
  that finds nothing says where else it would.
- *Dodaj program* names similar programmes while somebody types.

## Keyboard and touch

Every key is written on its button (`aria-keyshortcuts` and `<kbd>`), the list opens with `?`, and letters can be turned off for
people who dictate. `/` searches from any screen, and the first letter takes the place of the last words. The arrows go through
the queue, also while its card is read. Focus is always visible (`--ring`, lighter on a dark ground) and lands on what comes next:
the new programme's name after a decision, the row after a card is closed. Nothing needs hovering; on touch screens the letters
disappear, and a button that was tapped does not go on looking chosen.

## Where it comes from

Colours and fonts: Dr Kiwi App Design System. Grammar borrowed from three tools people use all day: Attio (white canvas, one
accent, a column of properties), Linear (dense lists, one key per action), Supabase (quiet frame, green accent). No logo, picture
or text of theirs is used.

To add a screen part: reuse the classes in `controls.css`, take values only from tokens, and write a new token here before using it.
A button that decides something is a `Press`, a message has a `ToastSlot` of its own.
