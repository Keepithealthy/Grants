import { useEffect, useId, useRef, useState } from 'react';
import type { KeyboardEvent, ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { useDeciding } from '../../data/deciding';
import type { Extra } from '../../data/deciding';
import { useHistory, usePeople } from '../../data/grants';
import type { DecideTo, ItemRow, ProjectCode } from '../../lib/contract';
import { useDraft } from '../../lib/drafts';
import { afterRender, focusAnswer, focusCard, goneOn } from '../../lib/focus';
import { useBack } from '../../lib/shortcuts';
import { STATE_PL, deadlineLong, decisionText, gaps, inline, resultText, sentences } from '../../lib/queue';
import { StageSelect } from '../progress/StageSelect';
import { Press } from '../shell/Press';
import type { PressProps } from '../shell/Press';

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
      const first = to === 'decyzja' && bar.current.querySelector<HTMLElement>('.ask button');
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
type Answer = 'tak' | 'nie' | 'nie wiem';

function Answers({ project, row, today, me, isOwner, decide, saving: locked }: AnswersProps) {
  /** Looking again at what has been decided. Nothing changes until another answer is chosen. */
  const [again, setAgain] = useState(false);
  /** The answer to the first question given just now. Until there is one, what was proposed or decided before stands. */
  const [given, setGiven] = useState<Answer | null>(null);
  const proposed = row.state === 'zgoda';
  const before = again && row.state === 'nie_dla_nas' ? 'nie' : proposed || (again && row.state !== 'pytanie') ? 'tak' : null;
  const answer = given ?? before;
  /** "Bierzemy" has been pressed: who leads is still to be said. */
  const [taking, setTaking] = useState(false);
  const forUs = useId(), worthIt = useId();

  function reconsider(on: boolean) {
    setAgain(on);
    setTaking(false);
    setGiven(null);
    if (!on) afterRender(focusCard);
  }
  function give(next: Answer) {
    // At once: were the focus to move later, it could be taken from what the next key has opened by then.
    flushSync(() => { setTaking(false); setGiven(next === before ? null : next); });
    if (next === 'tak') document.querySelector<HTMLElement>(`[aria-labelledby="${worthIt}"] button`)?.focus({ preventScroll: true });
  }
  const back = taking ? () => setTaking(false) : given ? () => setGiven(null) : again ? () => reconsider(false) : null;
  /** What has been begun is taken back one step at a time, with Escape or by pressing the same answer again. */
  function release() {
    focusAnswer(taking ? 1 : 0);
    back?.();
  }
  useBack(back && release);
  const choose: Decide = async (to, extra) => {
    const same = to === row.status && (extra?.reason ?? null) === row.reason && (extra?.question ?? null) === row.question;
    if (!again || !row.decided_at || !same) return decide(to, extra);
    reconsider(false);
    return true;
  };
  const button = (text: string, onPress: () => void, more: Partial<PressProps> = {}) => <Press locked={locked} onPress={onPress} {...more}>{text}</Press>;
  const to = (status: DecideTo, extra?: Extra) => () => void choose(status, extra);
  const says = (text: string, buttons?: ReactNode) => <div className="ask says"><b title={text}>{text}</b>{buttons}</div>;
  const open = taking ? 'bierzemy' : answer !== 'tak' ? answer : null;
  const details = open && <Details open={open} project={project} row={row} me={me} decide={choose} locked={locked} />;
  const answering = (which: Answer) => () => (given === which && !taking ? release() : give(which));

  if (row.item_type === 'zgloszenie') return says(resultText(row.status), <StageSelect row={row} isOwner={isOwner} />);

  switch (again ? 'ocena' : row.state) {
    case 'zakonczone':
      return row.new_edition
        ? says(`${resultText(row.status)}, nowa edycja`, button('Oceń ponownie', to('decyzja')))
        : says(resultText(row.status), <><StageSelect row={row} isOwner={isOwner} />{isOwner && button('Przywróć do oceny', to('decyzja'))}</>);
    case 'w_toku':
      return says(`Bierzemy. Prowadzi${row.owner ? ` ${row.owner}` : ': nie wskazano'}, ${inline(resultText(row.status))}`,
        isOwner && <>{button('Odpuszczamy', to('odpuszczone'))}{button('Przywróć do oceny', to('decyzja'))}</>);
    case 'pytanie':
      return says(decisionText('wyjasnic', row.question), button('Oceń bez czekania', () => reconsider(true)));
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
        {says(passed.startsWith('minął') ? `Termin ${passed}` : 'Nabór zamknięty', <>
          {button('Nie dla nas', answering('nie'), { pressed: answer === 'nie' })}
          {button('Obserwujemy', to('obserwuje'))}
        </>)}
        {details}
      </>;
    }
    case 'zgoda':
      if (!isOwner) return says('Czeka na zgodę Jana', button('Wycofaj', to('decyzja')));
  }

  const off = answer !== 'tak';
  const stands = (state: ItemRow['state']) => again && row.state === state;
  return (
    <>
      {proposed && <Proposal project={project} row={row} />}
      <div className="ask">
        <span id={forUs}>Dla nas?</span>
        <div className="answers" role="group" aria-labelledby={forUs}>
          {button('Tak', answering('tak'), { pressed: answer === 'tak', shortcut: 'T', autoFocus: again && !open })}
          {button('Nie', answering('nie'), { pressed: answer === 'nie', shortcut: 'N' })}
          {button('Nie wiem', answering('nie wiem'), { pressed: answer === 'nie wiem', shortcut: 'W' })}
        </div>
      </div>
      <div className={off ? 'ask off' : 'ask'}>
        <span id={worthIt}>Warto?</span>
        <div className="answers" role="group" aria-labelledby={worthIt}>
          {isOwner ? button('Bierzemy', () => (taking ? release() : setTaking(true)), { off, pressed: taking, shortcut: 'B' })
            : button('Zaproponuj', to('zgoda'), { off, shortcut: 'Z' })}
          {button('Obserwujemy', to('obserwuje'), { off, pressed: stands('obserwujemy'), shortcut: 'O', careful: proposed })}
          {button('Odpuszczamy', to('odpuszczone'), { off, pressed: stands('odpuszczone'), shortcut: 'D', careful: proposed })}
        </div>
      </div>
      {again && (
        <div className="ask again">
          {button('Przywróć do oceny', to('decyzja'))}
          {button('Bez zmian', () => reconsider(false))}
        </div>
      )}
      {details}
    </>
  );
}

/** Who would take it, and what they wrote about it last. */
function Proposal({ project, row }: { project: ProjectCode; row: ItemRow }) {
  const who = row.decided_by_name;
  const opinion = useHistory(project, row.key).data?.find((h) => h.kind === 'opinia' && h.author === who)?.body;
  return (
    <p className="proposal" title={opinion ?? undefined}>
      <b>{who ?? (row.decided_at ? 'Ktoś' : 'Claude')} proponuje wziąć.</b> {who && opinion ? `„${opinion}”` : 'Decyzja należy do Ciebie.'}
    </p>
  );
}

type DetailProps = { project: ProjectCode; row: ItemRow; me: string; decide: Decide; locked: boolean };

/** What a decision still needs: why not, what to check, or who leads. The answers stay where they were. */
function Details({ open, ...rest }: { open: 'nie' | 'nie wiem' | 'bierzemy' } & DetailProps) {
  const { row, decide, locked } = rest;
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => { box.current?.querySelector<HTMLElement>('button,textarea,select')?.focus({ preventScroll: true }); }, [open]);
  return (
    <div className="details" ref={box}>
      {open === 'nie' ? <>
        <span>Dlaczego?</span>
        <div className="reasons">
          {REASONS.map((reason, i) => (
            <Press key={reason} locked={locked} shortcut={String(i + 1)} pressed={row.reason === reason || undefined}
                   onPress={() => void decide('nie', { reason })}>{reason}</Press>
          ))}
        </div>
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
  const take = () => { if (person) void decide('przygotowanie', { person }); };
  if (people.isError && !people.data) {
    return <>
      <span role="alert">Nie udało się wczytać osób.</span>
      <button type="button" className="button" onClick={() => void people.refetch()}>Spróbuj ponownie</button>
    </>;
  }
  return <>
    <label htmlFor={id}>Kto prowadzi?</label>
    <select id={id} value={person?.id ?? ''} onChange={(e) => setChosen(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.repeat && !locked) { e.preventDefault(); take(); } }}>
      {known.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
    </select>
    <Press primary locked={locked} off={!person} onPress={take}>Potwierdź</Press>
  </>;
}
