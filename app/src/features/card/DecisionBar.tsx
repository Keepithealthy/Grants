import { useEffect, useId, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { useDeciding } from '../../data/deciding';
import type { Extra } from '../../data/deciding';
import { usePeople } from '../../data/grants';
import type { DecideTo, ItemRow, ProjectCode } from '../../lib/contract';
import { useDraft } from '../../lib/drafts';
import { DOUBLE_CLICK_MS, afterRender, focusCard, goneOn } from '../../lib/focus';
import { STATE_PL, blockers, deadlineLong, gaps, inline, resultText } from '../../lib/queue';
import { StageSelect } from '../progress/StageSelect';

/** Why a programme is not for us: the five answers of the mock-up. */
export const REASONS = ['Nie nasz temat', 'Nie spełniamy warunków', 'Brak partnera', 'Inny region', 'Za dużo pracy za tę kwotę'];
export const AS_CLAUDE = 'Zgodnie z oceną Claude';

interface BarProps {
  project: ProjectCode;
  row: ItemRow;
  today: string;
  isOwner: boolean;
  /** Told after a decision is saved; answers whether another programme takes this one's place. */
  onDecided?: (to: DecideTo) => boolean;
}

/** Nobody reads a proposal faster than this. Whoever presses sooner still presses for the programme before it. */
const LOOK_MS = 1500;
/** Until when a card that comes up comes up by itself, because the one before it has just been decided. */
let following = -Infinity;

export function DecisionBar(props: BarProps) {
  const { row, onDecided } = props;
  const bar = useRef<HTMLElement>(null);
  const deciding = useDeciding();

  async function decide(to: DecideTo, extra?: Extra) {
    const elsewhere = goneOn();
    following = Infinity;
    const saved = await deciding.decide([row], to, extra).finally(() => { following = performance.now() + 500; });
    if (!saved) return false;
    if (!onDecided?.(to)) {
      afterRender(() => {
        if (!bar.current || elsewhere()) return;
        const first = to === 'decyzja' && bar.current.querySelector<HTMLElement>('button');
        if (first) first.focus({ preventScroll: true });
        else focusCard();
      });
    }
    return true;
  }

  // A new state is a new set of questions; whatever was half answered belonged to the old one.
  return (
    <section ref={bar} className="dec" aria-label="Decyzja" aria-busy={deciding.pending || undefined}>
      <Answers key={`${row.key} ${row.state} ${row.decided_at}`} {...props} decide={decide} pending={deciding.pending} />
    </section>
  );
}

type Decide = (to: DecideTo, extra?: Extra) => Promise<boolean>;
type AnswersProps = BarProps & { decide: Decide; pending: boolean };
type Open = 'nie' | 'nie wiem' | 'bierzemy';
/** Whether presses are ignored just now. The moment of a double click is over before anybody could be told about it. */
interface Lock { on: boolean; shown: { 'aria-disabled'?: true; 'data-wait'?: true } }

/**
 * Every answer puts new buttons on the screen, on a phone right under the finger: they wait until a double tap is over.
 * A proposal, which one press can decide, waits until the person has had time to see that it is another one.
 */
function useLock(step: string, isProposal: boolean, pending: boolean): Lock {
  const [settled, setSettled] = useState<string | null>(null);
  const [unseen, setUnseen] = useState(() => isProposal && performance.now() < following);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(step), DOUBLE_CLICK_MS);
    return () => clearTimeout(timer);
  }, [step]);
  useEffect(() => {
    const timer = setTimeout(() => setUnseen(false), LOOK_MS);
    return () => clearTimeout(timer);
  }, []);
  const waits = settled !== step;
  return { on: pending || unseen || waits, shown: { 'aria-disabled': pending || unseen || undefined, 'data-wait': waits || undefined } };
}

function Answers({ project, row, today, isOwner, decide, pending }: AnswersProps) {
  const [yes, setYes] = useState(row.state === 'zgoda');
  const [open, setOpen] = useState<Open | null>(null);
  const second = useRef<HTMLDivElement>(null);
  const forUs = useId(), worthIt = useId();

  const lock = useLock(`${yes} ${open}`, row.state === 'zgoda', pending);
  const button = (text: string, onPress: () => void, more: { primary?: boolean; pressed?: boolean; off?: boolean } = {}) => (
    <button type="button" className={more.primary ? 'b pri' : 'b'} aria-pressed={more.pressed} disabled={more.off}
            {...lock.shown} onClick={() => { if (!lock.on) onPress(); }}>{text}</button>
  );
  const to = (status: DecideTo, extra?: Extra) => () => void decide(status, extra);
  const says = (text: string, buttons?: ReactNode) => <div className="q says"><b title={text}>{text}</b>{buttons}</div>;
  const details = open && <Details open={open} project={project} row={row} decide={decide} lock={lock} />;
  const unfold = (which: Open) => () => setOpen(which);

  if (row.item_type === 'zgloszenie') return says(resultText(row.status), <StageSelect row={row} isOwner={isOwner} />);

  switch (row.state) {
    case 'zakonczone':
      return row.new_edition
        ? says(`${resultText(row.status)}, nowa edycja`, button('Oceń ponownie', to('decyzja')))
        : says(resultText(row.status), <><StageSelect row={row} isOwner={isOwner} />{isOwner && button('Zmień decyzję', to('decyzja'))}</>);
    case 'w_toku':
      return says(`Bierzemy. Prowadzi${row.owner ? ` ${row.owner}` : ': nie wskazano'}, ${inline(resultText(row.status))}`,
        isOwner && button('Zmień decyzję', to('decyzja')));
    case 'pytanie':
      return says(row.question ? `Pytanie do Claude’a: ${row.question}` : 'Pytanie do Claude’a', button('Oceń bez czekania', to('decyzja')));
    case 'odrzucone_claude': {
      const why = blockers(row)[0] ?? row.why;
      return says(`Claude odrzucił wstępnie${why ? `: ${inline(why)}` : ''}`, <>
        {button('Przywróć do oceny', to('decyzja'), { primary: true })}
        {button('Potwierdź', to('nie', { reason: AS_CLAUDE }))}
      </>);
    }
    case 'obserwujemy':
    case 'odpuszczone':
    case 'nie_dla_nas':
      return row.state === 'obserwujemy' && !row.decided_at
        ? says('Obserwujemy, wstępnie wybrał Claude', button('Oceń', to('decyzja')))
        : says(`${STATE_PL[row.state]}${row.reason ? `: ${inline(row.reason)}` : ''}`, button('Zmień decyzję', to('decyzja')));
    case 'minal': {
      const passed = deadlineLong({ ...row, previous_deadline_on: null }, today);
      return <>
        {says(passed.startsWith('minął') ? `Termin ${passed}` : 'Nabór zamknięty', <>
          {button('Nie dla nas', unfold('nie'), { pressed: open === 'nie' })}
          {button('Obserwujemy', to('obserwuje'))}
        </>)}
        {details}
      </>;
    }
    case 'zgoda':
      if (!isOwner) return says('Czeka na zgodę Jana', button('Wycofaj', to('decyzja')));
  }

  const off = !yes;
  return (
    <>
      {row.state === 'zgoda' && (
        <p className="full"><b>{row.decided_by_name ?? (row.decided_at ? 'Ktoś' : 'Claude')} proponuje wziąć.</b> Decyzja należy do Ciebie.</p>
      )}
      <div className="q">
        <span id={forUs}>Dla nas?</span>
        <div className="grp" role="group" aria-labelledby={forUs}>
          {button('Tak', () => {
            setYes(true);
            setOpen(null);
            afterRender(() => second.current?.querySelector('button')?.focus({ preventScroll: true }));
          }, { pressed: yes && open !== 'nie' && open !== 'nie wiem' })}
          {button('Nie', unfold('nie'), { pressed: open === 'nie' })}
          {button('Nie wiem', unfold('nie wiem'), { pressed: open === 'nie wiem' })}
        </div>
      </div>
      <div className={off ? 'q off' : 'q'} ref={second}>
        <span id={worthIt}>Warto?</span>
        <div className="grp" role="group" aria-labelledby={worthIt}>
          {isOwner ? button('Bierzemy', unfold('bierzemy'), { primary: yes, off }) : button('Zaproponuj', to('zgoda'), { primary: yes, off })}
          {button('Obserwujemy', to('obserwuje'), { off })}
          {button('Odpuszczamy', to('odpuszczone'), { off })}
        </div>
      </div>
      {details}
    </>
  );
}

/** What a decision still needs: why not, what to check, or who leads. */
function Details({ open, project, row, decide, lock }: { open: Open } & DetailProps) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => { box.current?.querySelector<HTMLElement>('button,textarea,select')?.focus({ preventScroll: true }); }, [open]);
  return (
    <div className="sub" ref={box}>
      {open === 'nie' ? <>
        <span>Dlaczego?</span>
        {REASONS.map((reason) => (
          <button key={reason} type="button" className="b" {...lock.shown}
                  onClick={() => { if (!lock.on) void decide('nie', { reason }); }}>{reason}</button>
        ))}
      </> : open === 'nie wiem' ? <Question project={project} row={row} decide={decide} lock={lock} />
        : <Lead project={project} row={row} decide={decide} lock={lock} />}
    </div>
  );
}

type DetailProps = { project: ProjectCode; row: ItemRow; decide: Decide; lock: Lock };

function Question({ project, row, decide, lock }: DetailProps) {
  const field = useRef<HTMLTextAreaElement>(null);
  const id = useId();
  const [text, setText, forget] = useDraft(`${project} ${row.key} pytanie`, gaps(row).join('. ').slice(0, 1000));

  async function ask() {
    if (lock.on) return;
    if (!text.trim()) field.current?.focus();
    else if (await decide('wyjasnic', { question: text.trim() })) forget(text.trim());
  }
  return <>
    <label htmlFor={id}>Co Claude ma sprawdzić?</label>
    <textarea id={id} ref={field} rows={2} maxLength={1000} value={text} onChange={(e) => setText(e.target.value)} />
    <button type="button" className="b pri" {...lock.shown} onClick={() => void ask()}>Przekaż Claude</button>
  </>;
}

function Lead({ project, row, decide, lock }: DetailProps) {
  const id = useId();
  const people = usePeople(project);
  const [chosen, setChosen] = useState(row.owner_id);
  const person = people.data?.find((p) => p.id === chosen) ?? people.data?.[0];
  if (people.isError && !people.data) {
    return <>
      <span role="alert">Nie udało się wczytać osób.</span>
      <button type="button" className="b" onClick={() => void people.refetch()}>Spróbuj ponownie</button>
    </>;
  }
  return <>
    <label htmlFor={id}>Kto prowadzi?</label>
    <select id={id} value={person?.id ?? ''} onChange={(e) => setChosen(e.target.value)}>
      {people.data?.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
    </select>
    <button type="button" className="b pri" {...lock.shown} disabled={!person}
            onClick={() => { if (person && !lock.on) void decide('przygotowanie', { person }); }}>Potwierdź</button>
  </>;
}
