import { useEffect, useId, useRef, useState } from 'react';
import type { KeyboardEvent, MouseEvent, ReactNode } from 'react';
import { useDeciding } from '../../data/deciding';
import type { Extra } from '../../data/deciding';
import { usePeople } from '../../data/grants';
import type { DecideTo, ItemRow, ProjectCode } from '../../lib/contract';
import { useDraft } from '../../lib/drafts';
import { DOUBLE_CLICK_MS, afterRender, focusCard, goneOn } from '../../lib/focus';
import { STATE_PL, deadlineLong, gaps, inline, resultText, sentences } from '../../lib/queue';
import { StageSelect } from '../progress/StageSelect';

/** Why a programme is not for us: the five answers of the mock-up. */
export const REASONS = ['Nie nasz temat', 'Nie spełniamy warunków', 'Brak partnera', 'Inny region', 'Za dużo pracy za tę kwotę'];
export const AS_CLAUDE = 'Zgodnie z oceną Claude';

interface BarProps {
  project: ProjectCode;
  row: ItemRow;
  today: string;
  /** The id of the person who decides. */
  me: string;
  isOwner: boolean;
  /** Told at the moment of a decision; answers whether another programme takes this one's place. */
  onDecide?: (to: DecideTo) => boolean;
}

export function DecisionBar(props: BarProps) {
  const { row, onDecide } = props;
  const bar = useRef<HTMLElement>(null);
  const deciding = useDeciding();
  const saving = deciding.saving(row.key);

  async function decide(to: DecideTo, extra?: Extra) {
    const elsewhere = goneOn();
    const saved = deciding.decide([row], to, extra);
    // In the queue the next programme comes at once; this one is saved behind its back.
    if (onDecide?.(to) || !await saved) return saved;
    afterRender(() => {
      if (!bar.current || elsewhere()) return;
      const first = to === 'decyzja' && bar.current.querySelector<HTMLElement>('button');
      if (first) first.focus({ preventScroll: true });
      else focusCard();
    });
    return true;
  }

  // A new state is a new set of questions; whatever was half answered belonged to the old one.
  return (
    <section ref={bar} className="dock" aria-label="Decyzja" aria-busy={saving || undefined}>
      <Answers key={`${row.key} ${row.state} ${row.decided_at}`} {...props} decide={decide} saving={saving} />
    </section>
  );
}

type Decide = (to: DecideTo, extra?: Extra) => Promise<boolean>;
type AnswersProps = BarProps & { decide: Decide; saving: boolean };
type Open = 'nie' | 'nie wiem' | 'bierzemy';

/** Nobody reads a proposal faster than this. Whoever presses sooner still presses for the programme before it. */
const LOOK_MS = 1000;

/** One press decides about a proposal, so its buttons wait, and show it, until it can have been seen. */
function useUnseen(row: ItemRow): boolean {
  const [unseen, setUnseen] = useState(row.state === 'zgoda');
  useEffect(() => {
    const timer = setTimeout(() => setUnseen(false), LOOK_MS);
    return () => clearTimeout(timer);
  }, []);
  return unseen;
}

interface PressProps { locked: boolean; onPress: () => void; shortcut?: string; primary?: boolean; pressed?: boolean; off?: boolean; children: string }

function Press({ locked, onPress, shortcut, primary, pressed, off, children }: PressProps) {
  /** A button that has come up under the pointer does not take the second half of the double click that brought it. */
  const [shown] = useState(() => performance.now());
  const press = (event: MouseEvent) => {
    if (!locked && (event.detail < 2 || event.timeStamp - shown > DOUBLE_CLICK_MS)) onPress();
  };
  return (
    <button type="button" className={primary ? 'button primary' : 'button'} aria-pressed={pressed} disabled={off} aria-keyshortcuts={shortcut}
            aria-disabled={locked || undefined} onClick={press}
            onKeyDown={(event) => { if (event.repeat) event.preventDefault(); /* Enter held a moment too long is one press */ }}>
      {children}{shortcut && <kbd aria-hidden="true">{shortcut.replace('Control+Enter', 'Ctrl ↵')}</kbd>}
    </button>
  );
}

function Answers({ project, row, today, me, isOwner, decide, saving }: AnswersProps) {
  /** Looking again at what has been decided. Nothing changes until another answer is chosen. */
  const [again, setAgain] = useState(false);
  const [yes, setYes] = useState(row.state === 'zgoda');
  const [open, setOpen] = useState<Open | null>(null);
  const second = useRef<HTMLDivElement>(null);
  const forUs = useId(), worthIt = useId();
  const unseen = useUnseen(row), locked = saving || unseen;

  function reconsider(on: boolean) {
    setAgain(on);
    setYes(on && (row.state === 'obserwujemy' || row.state === 'odpuszczone'));
    setOpen(on && row.state === 'nie_dla_nas' ? 'nie' : null);
    if (!on) afterRender(focusCard);
  }
  const choose: Decide = async (to, extra) => {
    const same = to === row.status && (extra?.reason ?? null) === row.reason && (extra?.question ?? null) === row.question;
    if (!again || !row.decided_at || !same) return decide(to, extra);
    reconsider(false);
    return true;
  };
  const button = (text: string, onPress: () => void, more: Partial<PressProps> = {}) => <Press locked={locked} onPress={onPress} {...more}>{text}</Press>;
  const to = (status: DecideTo, extra?: Extra) => () => void choose(status, extra);
  const says = (text: string, buttons?: ReactNode) => <div className="ask says"><b title={text}>{text}</b>{buttons}</div>;
  const details = open && <Details open={open} project={project} row={row} me={me} decide={choose} locked={locked} />;
  const unfold = (which: Open) => () => setOpen(which);

  if (row.item_type === 'zgloszenie') return says(resultText(row.status), <StageSelect row={row} isOwner={isOwner} />);

  switch (again ? 'ocena' : row.state) {
    case 'zakonczone':
      return row.new_edition
        ? says(`${resultText(row.status)}, nowa edycja`, button('Oceń ponownie', to('decyzja')))
        : says(resultText(row.status), <><StageSelect row={row} isOwner={isOwner} />{isOwner && button('Przywróć do oceny', to('decyzja'))}</>);
    case 'w_toku':
      return says(`Bierzemy. Prowadzi${row.owner ? ` ${row.owner}` : ': nie wskazano'}, ${inline(resultText(row.status))}`,
        isOwner && button('Przywróć do oceny', to('decyzja')));
    case 'pytanie':
      return says(row.question ? `Pytanie do Claude’a: ${row.question}` : 'Pytanie do Claude’a', button('Oceń bez czekania', () => reconsider(true)));
    case 'odrzucone_claude': {
      const why = sentences(row.blocker)[0] ?? row.why;
      return says(`Claude odrzucił wstępnie${why ? `: ${inline(why)}` : ''}`, <>
        {button('Przywróć do oceny', to('decyzja'), { primary: true })}
        {button('Potwierdź', to('nie', { reason: AS_CLAUDE }))}
      </>);
    }
    case 'obserwujemy':
    case 'odpuszczone':
    case 'nie_dla_nas':
      return row.state === 'obserwujemy' && !row.decided_at
        ? says('Obserwujemy, wstępnie wybrał Claude', button('Oceń', () => reconsider(true)))
        : says(`${row.state ? STATE_PL[row.state] : ''}${row.reason ? `: ${inline(row.reason)}` : ''}`, button('Zmień decyzję', () => reconsider(true)));
    case 'minal': {
      const passed = deadlineLong({ ...row, previous_deadline_on: null }, today);
      return <>
        {details}
        {says(passed.startsWith('minął') ? `Termin ${passed}` : 'Nabór zamknięty', <>
          {button('Nie dla nas', unfold('nie'), { pressed: open === 'nie' })}
          {button('Obserwujemy', to('obserwuje'))}
        </>)}
      </>;
    }
    case 'zgoda':
      if (!isOwner) return says('Czeka na zgodę Jana', button('Wycofaj', to('decyzja')));
  }

  function sayYes() {
    setYes(true);
    setOpen(null);
    afterRender(() => second.current?.querySelector('button')?.focus({ preventScroll: true }));
  }
  const off = !yes;
  const stands = (state: ItemRow['state']) => again && row.state === state;
  return (
    <>
      {row.state === 'zgoda' && (
        <p className="proposal"><b>{row.decided_by_name ?? (row.decided_at ? 'Ktoś' : 'Claude')} proponuje wziąć.</b> Decyzja należy do Ciebie.</p>
      )}
      {details}
      <div className="ask">
        <span id={forUs}>Dla nas?</span>
        <div className="answers" role="group" aria-labelledby={forUs}>
          <Press locked={locked} onPress={sayYes} pressed={yes && open !== 'nie' && open !== 'nie wiem'} shortcut="T">Tak</Press>
          {button('Nie', unfold('nie'), { pressed: open === 'nie', shortcut: 'N' })}
          {button('Nie wiem', unfold('nie wiem'), { pressed: open === 'nie wiem', shortcut: 'W' })}
        </div>
      </div>
      <div className={off ? 'ask off' : 'ask'} ref={second}>
        <span id={worthIt}>Warto?</span>
        <div className="answers" role="group" aria-labelledby={worthIt}>
          {isOwner ? button('Bierzemy', unfold('bierzemy'), { off, pressed: open === 'bierzemy', shortcut: 'B' })
            : button('Zaproponuj', to('zgoda'), { off, shortcut: 'Z' })}
          {button('Obserwujemy', to('obserwuje'), { off, pressed: stands('obserwujemy'), shortcut: 'O' })}
          {button('Odpuszczamy', to('odpuszczone'), { off, pressed: stands('odpuszczone'), shortcut: 'D' })}
        </div>
      </div>
      {again && (
        <div className="ask again">
          {button('Przywróć do oceny', to('decyzja'))}
          {button('Bez zmian', () => reconsider(false))}
        </div>
      )}
    </>
  );
}

type DetailProps = { project: ProjectCode; row: ItemRow; me: string; decide: Decide; locked: boolean };

/** What a decision still needs: why not, what to check, or who leads. Above the answers, which stay where they were. */
function Details({ open, ...rest }: { open: Open } & DetailProps) {
  const { row, decide, locked } = rest;
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => { box.current?.querySelector<HTMLElement>('button,textarea,select')?.focus({ preventScroll: true }); }, [open]);
  return (
    <div className="details" ref={box}>
      {open === 'nie' ? <>
        <span>Dlaczego?</span>
        {REASONS.map((reason, i) => (
          <Press key={reason} locked={locked} shortcut={String(i + 1)} pressed={row.reason === reason || undefined}
                 onPress={() => void decide('nie', { reason })}>{reason}</Press>
        ))}
      </> : open === 'nie wiem' ? <Question {...rest} /> : <Lead {...rest} />}
    </div>
  );
}

function Question({ project, row, decide, locked }: DetailProps) {
  const field = useRef<HTMLTextAreaElement>(null);
  const id = useId();
  const [text, setText, forget] = useDraft(`${project} ${row.key} pytanie`);

  async function ask() {
    if (!text.trim()) field.current?.focus();
    else if (await decide('wyjasnic', { question: text.trim() })) forget(text.trim());
  }
  const send = (event: KeyboardEvent) => {
    if (event.key === 'Enter' && (event.ctrlKey || event.metaKey) && !locked) void ask();
  };
  function add(gap: string) {
    const before = text.trim();
    setText(`${before}${before && (/[.?!,;]$/.test(before) ? ' ' : ', ')}${before ? inline(gap) : gap}`.slice(0, 1000));
    field.current?.focus();
  }
  return <>
    <label htmlFor={id}>Co Claude ma sprawdzić?</label>
    <textarea id={id} ref={field} rows={2} maxLength={1000} value={text} onChange={(e) => setText(e.target.value)} onKeyDown={send} />
    <Press primary locked={locked} onPress={() => void ask()} shortcut="Control+Enter">Przekaż Claude</Press>
    <div className="hints" role="group" aria-label="Czego nie wiemy">
      {gaps(row).map((gap) => <button key={gap} type="button" className="hint" onClick={() => add(gap)}>{gap}</button>)}
    </div>
  </>;
}

/** Whoever proposed it leads, and otherwise whoever takes it, unless somebody else is chosen. */
function Lead({ project, row, me, decide, locked }: DetailProps) {
  const id = useId();
  const people = usePeople(project);
  const [chosen, setChosen] = useState(row.owner_id);
  const known = people.data ?? [];
  const person = known.find((p) => p.id === chosen) ?? known.find((p) => row.state === 'zgoda' && p.name === row.decided_by_name)
    ?? known.find((p) => p.id === me) ?? known[0];
  if (people.isError && !people.data) {
    return <>
      <span role="alert">Nie udało się wczytać osób.</span>
      <button type="button" className="button" onClick={() => void people.refetch()}>Spróbuj ponownie</button>
    </>;
  }
  return <>
    <label htmlFor={id}>Kto prowadzi?</label>
    <select id={id} value={person?.id ?? ''} onChange={(e) => setChosen(e.target.value)}>
      {known.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
    </select>
    <Press primary locked={locked} off={!person} onPress={() => { if (person) void decide('przygotowanie', { person }); }}>Potwierdź</Press>
  </>;
}
