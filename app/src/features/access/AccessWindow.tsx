import { useEffect, useId, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { useAccess, useAddPerson, useNewLink, useSetAccess } from '../../data/access';
import { ApiError, unanswered } from '../../lib/api';
import { PROJECTS } from '../../lib/contract';
import type { AccessRow, ProjectCode } from '../../lib/contract';
import { doubleClickOver, focusField } from '../../lib/focus';
import { changeText, projectNames, standing, unseenText } from '../../lib/people';
import { inline } from '../../lib/queue';
import { invitationLink } from '../../lib/route';
import { Field } from '../shell/Field';
import { ToastSlot, useToast } from '../shell/Toast';
import { AlertIcon, CheckIcon, PlusIcon } from '../shell/icons';

/** A link that has just been made. The database keeps only its fingerprint, so this is the one time it can be shown. */
interface Made { token: string; person: Pick<AccessRow, 'name' | 'projects' | 'seen_on' | 'link_until'> }

/** Who may use the app and what each of them sees. */
export function AccessWindow({ me, today, onClose }: { me: string; today: string; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useId();
  const [step, setStep] = useState<'list' | 'add' | Made>('list');
  useEffect(() => { if (!dialog.current?.open) dialog.current?.showModal(); }, []);
  // Left to the browser, the focus would begin on somebody's new password.
  useEffect(() => { dialog.current?.querySelector<HTMLElement>('[data-first]')?.focus(); }, [step]);
  /** Any sooner, the second half of a double click would land on somebody's tick. */
  const back = () => void doubleClickOver().then(() => setStep('list'));
  return (
    <dialog ref={dialog} className={step === 'list' ? 'window access' : 'window'} aria-labelledby={heading} onClose={onClose}
            onCancel={(event) => { if (step !== 'list') { event.preventDefault(); back(); } }}>
      <div>
        {step === 'list' ? <People heading={heading} me={me} today={today} onAdd={() => setStep('add')} onMade={setStep} onClose={() => dialog.current?.close()} />
          : step === 'add' ? <AddPerson heading={heading} onMade={setStep} onBack={back} />
          : <LinkFor heading={heading} made={step} onBack={back} />}
      </div>
      <ToastSlot place="window" />
    </dialog>
  );
}

interface PeopleProps { heading: string; me: string; today: string; onAdd: () => void; onMade: (made: Made) => void; onClose: () => void }

function People({ heading, me, today, onAdd, onMade, onClose }: PeopleProps) {
  const people = useAccess(), link = useNewLink();
  const toast = useToast();

  async function makeLink(person: AccessRow) {
    if (link.isPending) return;
    const say = toast.begin();
    try {
      onMade({ token: await link.mutateAsync(person.id), person });
    } catch (error) {
      if (!(error instanceof ApiError)) throw error;
      say.fail(inline(error.message), { title: person.name, retry: unanswered(error) ? () => void makeLink(person) : undefined });
    }
  }

  return <>
    <h2 id={heading} tabIndex={-1} data-first>Dostęp</h2>
    <p className="meta">Kto widzi projekt, ten ocenia w nim programy i prowadzi wnioski. „Bierzemy” zatwierdzasz tylko Ty.</p>
    {people.data ? (
      <ul className="people">
        <li className="head" aria-hidden="true"><span>Osoba</span>{PROJECTS.map((p) => <span key={p.code}>{p.name}</span>)}</li>
        {people.data.map((person) => {
          const [says, kind] = standing(person, today), mine = person.id === me;
          if (person.role === 'owner') {
            return <li key={person.id}><b>{person.name}{mine && ' (Ty)'}</b><span className="meta all">{mine ? 'widzisz' : 'widzi'} oba projekty</span></li>;
          }
          return (
            <li key={person.id}>
              <div>
                <b>{person.name}</b> <span className="meta">{person.email}</span>
                <p className="meta">
                  {says}{kind && <>, <button type="button" className="link" aria-disabled={link.isPending || undefined} onClick={() => void makeLink(person)}>
                    {kind}<span className="vh"> dla: {person.name}</span>
                  </button></>}
                </p>
                {person.leads_unseen > 0 && <p className="meta warn">{unseenText(person.leads_unseen)}</p>}
              </div>
              {PROJECTS.map((project) => <Tick key={project.code} person={person} project={project} />)}
            </li>
          );
        })}
      </ul>
    ) : people.isError ? (
      <p className="notice" role="alert">
        <AlertIcon /><span>Nie udało się wczytać listy. {people.error.message} <button type="button" className="link" onClick={() => void people.refetch()}>Spróbuj ponownie</button></span>
      </p>
    ) : <p className="meta slow">Wczytuję…</p>}
    <footer>
      <button type="button" className="button" onClick={onAdd}><PlusIcon />Dodaj osobę</button>
      <button type="button" className="button" onClick={onClose}>Zamknij</button>
    </footer>
  </>;
}

/** One project for one person. */
function Tick({ person, project: { code, name } }: { person: AccessRow; project: (typeof PROJECTS)[number] }) {
  const save = useSetAccess();
  const toast = useToast();
  const box = useRef<HTMLInputElement>(null);
  /** What was chosen and is still being saved. */
  const [chosen, setChosen] = useState<boolean | null>(null);

  /** The way back is the same the other way round, offered once. Its button goes with it, so the focus goes to the tick. */
  async function set(on: boolean, back = false) {
    const say = toast.begin();
    setChosen(on);
    try {
      await save.mutateAsync({ member: person.id, project: code, on });
      say.show(changeText(code, on), { title: person.name, undo: back ? undefined : () => { box.current?.focus(); void set(!on, true); } });
    } catch (error) {
      if (!(error instanceof ApiError)) throw error;
      say.fail(inline(error.message), { title: person.name, retry: unanswered(error) ? () => void set(on, back) : undefined });
    }
    setChosen(null);
  }
  return (
    <label className="tick">
      <input ref={box} type="checkbox" aria-label={`${person.name}: ${name}`} checked={chosen ?? person.projects.includes(code)}
             onChange={(e) => { if (chosen === null) void set(e.target.checked); }} />
      <span>{name}</span>
    </label>
  );
}

const FIELDS = ['name', 'email', 'projects'] as const;
/** What the HTML standard calls an address, with a dot in the domain. The database and the account service take no other. */
const ADDRESS = /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?(\.[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)+$/;

function AddPerson({ heading, onMade, onBack }: { heading: string; onMade: (made: Made) => void; onBack: () => void }) {
  const form = useRef<HTMLFormElement>(null);
  const wrongId = useId();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [projects, setProjects] = useState<ProjectCode[]>([]);
  /** Nobody is told what is missing before they have tried to go on without it. */
  const [tried, setTried] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const people = useAccess().data, add = useAddPerson();

  const person = { name: name.trim(), email: email.trim().toLowerCase(), projects };
  const wrong: Partial<Record<(typeof FIELDS)[number], string>> = {
    name: person.name ? undefined : 'Wpisz imię i nazwisko.',
    email: !person.email ? 'Wpisz adres e-mail.' : ADDRESS.test(person.email) ? undefined : 'To nie jest adres e-mail.',
    projects: projects.length ? undefined : 'Zaznacz przynajmniej jeden projekt.',
  };
  const says = tried ? wrong : {};

  async function save(event: FormEvent) {
    event.preventDefault();
    if (add.isPending) return;
    setTried(true);
    setProblem(null);
    const first = FIELDS.find((field) => wrong[field]);
    if (first) { form.current?.querySelector<HTMLElement>(`[name="${first}"]`)?.focus(); return; }
    try {
      onMade({ token: await add.mutateAsync(person), person: { ...person, seen_on: null, link_until: null } });
    } catch (error) {
      if (!(error instanceof ApiError)) throw error;
      const known = people?.find((p) => p.email.toLowerCase() === person.email);
      setProblem(error.code === 'already_exists' ? `Ten adres już jest na liście${known ? `: ${known.name}` : ''}.` : error.message);
    }
  }

  return <>
    <h2 id={heading}>Dodaj osobę</h2>
    <form ref={form} noValidate onSubmit={(event) => void save(event)}>
      <Field label="Imię i nazwisko" name="name" maxLength={80} value={name} onText={setName} wrong={says.name} data-first />
      <Field label="Adres e-mail" name="email" type="email" value={email} wrong={says.email} onText={(text) => { setEmail(text); setProblem(null); }} />
      <fieldset className="field sees" aria-describedby={says.projects && wrongId}>
        <legend>Co widzi</legend>
        {PROJECTS.map((p) => (
          <label className="tick" key={p.code}>
            <input type="checkbox" name="projects" aria-invalid={says.projects ? true : undefined} checked={projects.includes(p.code)}
                   onChange={(e) => setProjects(e.target.checked ? [...projects, p.code] : projects.filter((code) => code !== p.code))} />
            {p.name}
          </label>
        ))}
        {says.projects && <span id={wrongId} className="danger">{says.projects}</span>}
      </fieldset>
      {problem && <p className="notice" role="alert"><AlertIcon />{problem}</p>}
      <footer>
        <button type="button" className="button" onClick={onBack}>Anuluj</button>
        <button className="button primary" aria-disabled={add.isPending || undefined}>{add.isPending ? 'Tworzę…' : 'Utwórz link'}</button>
      </footer>
    </form>
  </>;
}

function LinkFor({ heading, made: { token, person }, onBack }: { heading: string; made: Made; onBack: () => void }) {
  const field = useRef<HTMLInputElement>(null);
  const [copied, setCopied] = useState<boolean | null>(null);
  const link = invitationLink(token), known = person.seen_on !== null;

  async function copy(event: FormEvent) {
    event.preventDefault();
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
    } catch {
      setCopied(false);
      focusField(field.current);
    }
  }

  return <>
    <h2 id={heading}>Link dla: {person.name}</h2>
    <p className="meta">
      Wyślij go tylko tej osobie, na przykład w prywatnej wiadomości na Slacku. Działa 7 dni i tylko raz.{' '}
      {known ? 'Dopóki go nie użyje, działa stare hasło.' : 'Zaproszona osoba sama ustawi hasło.'}
      {person.link_until && ' Poprzedni link już nie działa.'}
    </p>
    <form onSubmit={(event) => void copy(event)}>
      <label className="field">
        {known ? 'Link do nowego hasła' : 'Zaproszenie'}
        <input ref={field} readOnly value={link} onFocus={(e) => e.target.select()} />
      </label>
      <p className="done"><CheckIcon />Zobaczy: {projectNames(person.projects)}</p>
      {copied === false && <p className="notice" role="alert"><AlertIcon />Nie udało się skopiować. Link jest zaznaczony, skopiuj go ręcznie.</p>}
      <p className="vh" role="status">{copied && 'Link skopiowany'}</p>
      <footer>
        <button type="button" className="button" onClick={onBack}>Gotowe</button>
        <button className="button primary" data-first>{copied ? 'Skopiowano' : 'Kopiuj link'}</button>
      </footer>
    </form>
  </>;
}
