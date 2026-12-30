import { useEffect, useId, useRef, useState } from 'react';
import type { FormEvent, InputHTMLAttributes } from 'react';
import { useAddProgramme, useCurrentItems, useRemoveProgramme } from '../../data/grants';
import { ApiError, unanswered } from '../../lib/api';
import { PROJECTS } from '../../lib/contract';
import type { ItemRow, ProjectCode } from '../../lib/contract';
import { useDraft } from '../../lib/drafts';
import { afterRender, doubleClickOver, focusCard, keepFocus } from '../../lib/focus';
import { webAddress } from '../../lib/link';
import { STATE_PL, WAITING, inline, similar, stateText } from '../../lib/queue';
import { closeCard, formatRoute } from '../../lib/route';
import type { Go } from '../../lib/route';
import { AlertIcon } from '../shell/icons';
import { Press } from '../shell/Press';
import { useToast } from '../shell/Toast';

interface AddProgrammeProps { project: ProjectCode; today: string; go: Go; onClose: () => void }
const FIELDS = ['title', 'url', 'deadline'] as const;
type Wrong = Partial<Record<(typeof FIELDS)[number], string>>;

const LONGEST = 120;
/** Said while the name is being typed or pasted: were the rest of it just cut, nobody would notice. */
const tooLong = (name: string) => (name.length > LONGEST ? `Skróć nazwę do ${LONGEST} znaków. Teraz ma ${name.length}.` : undefined);

/** A call somebody heard about. A name is enough; Claude finds the rest. */
export function AddProgramme({ project, today, go, onClose }: AddProgrammeProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const form = useRef<HTMLFormElement>(null);
  const heading = useId();
  const [title, setTitle, forgetTitle] = useDraft('dodaj nazwa');
  const [url, setUrl, forgetUrl] = useDraft('dodaj link');
  const [deadline, setDeadline, forgetDeadline] = useDraft('dodaj termin');
  const [wrong, setWrong] = useState<Wrong>({});
  const [problem, setProblem] = useState<{ text: string; known?: ItemRow } | null>(null);
  const add = useAddProgramme(project), remove = useRemoveProgramme(project);
  const current = useCurrentItems(project);
  const toast = useToast();
  useEffect(() => { if (!dialog.current?.open) dialog.current?.showModal(); }, []);

  function show(key: string, view: 'decyzje' | 'programy') {
    dialog.current?.close();
    go({ project, view, key });
    afterRender(focusCard);
  }
  const open = (row: ItemRow) => show(row.key, WAITING.includes(row.state) ? 'decyzje' : 'programy');

  const field = (name: (typeof FIELDS)[number]) => form.current?.elements.namedItem(name) as HTMLInputElement;

  /** What is wrong with each field, in our words: a browser says it in its own language, and only about the first one. */
  function check(address: string | null): Wrong {
    const says: Wrong = { title: title.trim() ? tooLong(title.trim()) : 'Wpisz nazwę programu.' };
    if (address === null) says.url = 'To nie jest adres strony. Najlepiej skopiować go z przeglądarki.';
    if (field('deadline').validity.badInput) says.deadline = 'Dokończ datę albo ją usuń.';
    else if (deadline && deadline < today) says.deadline = 'Ten dzień już minął.';
    return says;
  }

  /** One added by mistake goes as if it had never been there, and whoever still looks at it goes back to where they were. */
  async function takeBack(key: string, name: string) {
    const say = toast.begin();
    const leave = () => { if (window.location.hash === formatRoute({ project, view: 'decyzje', key })) closeCard(go); };
    await doubleClickOver();
    leave();
    try {
      await remove.mutateAsync(key);
      leave(); // the only one in the queue has been opened again by itself in the meantime
      say.show('cofnięto', { title: name });
    } catch (error) {
      if (!(error instanceof ApiError)) throw error;
      say.fail(inline(error.message), { title: name, retry: unanswered(error) ? () => void takeBack(key, name) : undefined });
    }
    keepFocus();
  }

  async function save(anyway: boolean) {
    if (add.isPending) return;
    const address = url.trim() && webAddress(url.trim()), says = check(address);
    setWrong(says);
    setProblem(null);
    const first = FIELDS.find((name) => says[name]);
    if (first || address === null) { field(first ?? 'url').focus(); return; }
    const say = toast.begin(), name = title.trim();
    try {
      const key = await add.mutateAsync({ title: name, url: address, deadline, anyway });
      if (dialog.current?.open) show(key, 'decyzje'); // whoever has closed it is busy with something else
      say.show('dodano do oceny', { title: name, undo: () => void takeBack(key, name) });
    } catch (error) {
      if (!(error instanceof ApiError)) throw error;
      const known = error.code === 'already_exists' ? current().find((r) => r.key === error.keys[0]) : undefined;
      setProblem(known ? { text: `Ten program już jest na liście: ${known.title}, ${inline(stateText(known))}.`, known } : { text: error.message });
    }
  }

  // Closing gives the text up; an expired session takes the window away without closing it.
  const closed = () => { forgetTitle(); forgetUrl(); forgetDeadline(); onClose(); };
  /** What was said about the old text does not hold for the new one. */
  const change = (name: (typeof FIELDS)[number], set: (text: string) => void) => (text: string) => {
    set(text);
    setWrong(({ [name]: _, ...others }) => others);
    setProblem(null);
  };
  const { known } = problem ?? {};
  const same = known ? [] : similar(current(), title);
  return (
    <dialog ref={dialog} className="window" aria-labelledby={heading} onClose={closed}>
      <div>
        <h2 id={heading}>Dodaj program</h2>
        <p className="meta">Do projektu: {PROJECTS.find((p) => p.code === project)?.name}. Resztę danych uzupełni Claude.</p>
        <form ref={form} noValidate onSubmit={(e: FormEvent) => { e.preventDefault(); void save(false); }}>
          <Field label="Nazwa" name="title" value={title} onText={change('title', setTitle)} wrong={wrong.title ?? tooLong(title.trim())} />
          <div className="same">
            <p className="meta" role="status">{same.length > 0 && `Podobne na liście: ${same.length}`}</p>
            <ul>
              {same.slice(0, 3).map((row) => (
                <li key={row.key}>
                  <button type="button" className="link" title={row.title} onClick={() => open(row)}><span className="ellipsis">{row.title}</span></button>
                  <span className="meta">{row.state && inline(STATE_PL[row.state])}</span>
                </li>
              ))}
            </ul>
          </div>
          <Field label="Link do naboru" name="url" type="url" inputMode="url" value={url} onText={change('url', setUrl)} wrong={wrong.url} />
          <Field label="Termin, jeśli znany" name="deadline" type="date" min={today} value={deadline}
                 onText={change('deadline', setDeadline)} wrong={wrong.deadline} />
          {problem && <p className="notice" role="alert"><AlertIcon />{problem.text}</p>}
          <footer>
            {known && <button type="button" className="button" aria-disabled={add.isPending || undefined} onClick={() => void save(true)}>Dodaj mimo to</button>}
            <button type="button" className="button" onClick={() => dialog.current?.close()}>Anuluj</button>
            {known ? <Press primary autoFocus locked={add.isPending} onPress={() => open(known)}>Otwórz</Press>
              : <button className="button primary" aria-disabled={add.isPending || undefined}>{add.isPending ? 'Dodaję…' : 'Dodaj'}</button>}
          </footer>
        </form>
      </div>
    </dialog>
  );
}

type FieldProps = { label: string; wrong?: string; onText: (text: string) => void } & InputHTMLAttributes<HTMLInputElement>;

function Field({ label, wrong, onText, ...input }: FieldProps) {
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <input id={id} autoComplete="off" aria-invalid={wrong ? true : undefined} aria-describedby={wrong && `${id}-wrong`}
             onChange={(e) => onText(e.target.value)} {...input} />
      {wrong && <span id={`${id}-wrong`} className="danger">{wrong}</span>}
    </div>
  );
}
