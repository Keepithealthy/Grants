import { useEffect, useId, useRef, useState } from 'react';
import type { ChangeEvent, FormEvent } from 'react';
import { useAddProgramme, useCurrentItems } from '../../data/grants';
import { ApiError } from '../../lib/api';
import type { ItemRow, ProjectCode } from '../../lib/contract';
import { useDraft } from '../../lib/drafts';
import { afterRender, focusCard } from '../../lib/focus';
import { inline, stateText } from '../../lib/queue';
import type { Go } from '../../lib/route';
import { useToast } from '../shell/Toast';

interface AddProgrammeProps { project: ProjectCode; today: string; go: Go; onClose: () => void }

/** A call somebody heard about. A name is enough; Claude finds the rest. */
export function AddProgramme({ project, today, go, onClose }: AddProgrammeProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useId();
  const [title, setTitle, forgetTitle] = useDraft('dodaj nazwa');
  const [url, setUrl, forgetUrl] = useDraft('dodaj link');
  const [deadline, setDeadline, forgetDeadline] = useDraft('dodaj termin');
  const [problem, setProblem] = useState<{ text: string; known?: ItemRow } | null>(null);
  const add = useAddProgramme(project);
  const current = useCurrentItems(project);
  const toast = useToast();
  useEffect(() => { if (!dialog.current?.open) dialog.current?.showModal(); }, []);

  function show(key: string, view: 'decyzje' | 'programy') {
    dialog.current?.close();
    go({ project, view, key });
    afterRender(focusCard);
  }

  async function save(anyway: boolean) {
    if (add.isPending) return;
    setProblem(null);
    const say = toast.begin();
    try {
      const key = await add.mutateAsync({ title: title.trim(), url: url.trim(), deadline, anyway });
      if (dialog.current?.open) show(key, 'decyzje'); // whoever has closed it is busy with something else
      say.show(`${title.trim()}: dodano do oceny`);
    } catch (error) {
      if (!(error instanceof ApiError)) throw error;
      const known = error.code === 'already_exists' ? current().find((r) => r.key === error.keys[0]) : undefined;
      setProblem(known ? { text: `Ten program już jest na liście: ${known.title}, ${inline(stateText(known))}.`, known } : { text: error.message });
    }
  }

  // Closing gives the text up; an expired session takes the window away without closing it.
  const closed = () => { forgetTitle(); forgetUrl(); forgetDeadline(); onClose(); };
  /** What was said about the old text does not hold for the new one. */
  const change = (set: (text: string) => void) => (event: ChangeEvent<HTMLInputElement>) => { set(event.target.value); setProblem(null); };
  const { known } = problem ?? {};
  const waits = known?.state === 'ocena' || known?.state === 'zgoda' || known?.state === 'pytanie';
  return (
    <dialog ref={dialog} className="adder" aria-labelledby={heading} onClose={closed}>
      <h2 id={heading}>Dodaj program</h2>
      <p className="meta">Resztę danych Claude uzupełni do następnego dnia roboczego.</p>
      <form onSubmit={(e: FormEvent) => { e.preventDefault(); void save(false); }}>
        <label>Nazwa
          <input required maxLength={120} autoComplete="off" pattern=".*\S.*" title="Wpisz nazwę programu"
                 value={title} onChange={change(setTitle)} />
        </label>
        <label>Link do naboru
          <input type="url" placeholder="https://" autoComplete="off" pattern="[hH][tT][tT][pP][sS]?://.+" title="Adres zaczyna się od https://"
                 value={url} onChange={change(setUrl)} />
        </label>
        <label>Termin, jeśli znany
          <input type="date" min={today} value={deadline} onChange={change(setDeadline)} />
        </label>
        {problem && <p className="bad" role="alert">{problem.text}</p>}
        <div className="bt">
          {known ? <>
            <button type="button" className="b" onClick={() => show(known.key, waits ? 'decyzje' : 'programy')}>Otwórz</button>
            <button type="button" className="b" aria-disabled={add.isPending || undefined} onClick={() => void save(true)}>Dodaj mimo to</button>
          </> : null}
          <button type="button" className="b" onClick={() => dialog.current?.close()}>Anuluj</button>
          <button className="b pri" aria-disabled={add.isPending || undefined}>Dodaj</button>
        </div>
      </form>
    </dialog>
  );
}
