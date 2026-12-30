import type { FormEvent } from 'react';
import { useAddOpinion, useHistory } from '../../data/grants';
import type { HistoryRow, ItemRow, ProjectCode } from '../../lib/contract';
import { useDraft } from '../../lib/drafts';
import { ago, decisionText, warsawDay } from '../../lib/queue';

const said = (h: HistoryRow) => h.kind === 'opinia' || h.kind === 'odpowiedz';
const text = (h: HistoryRow): string => (said(h) ? h.body ?? ''
  : h.kind === 'cofniecie' ? 'Cofa decyzję' : decisionText(h.to_status, h.body, h.from_status));

/** What people wrote stands out from what they pressed. */
export function History({ project, row, today }: { project: ProjectCode; row: ItemRow; today: string }) {
  const history = useHistory(project, row.key);
  const opinion = useAddOpinion(project);
  const [draft, setDraft, forget] = useDraft(`${project} ${row.key} opinia`);

  async function add(event: FormEvent) {
    event.preventDefault();
    const body = draft.trim();
    if (!body || opinion.isPending) return;
    await opinion.mutateAsync({ key: row.key, body }).then(() => forget(body), () => {});
  }

  return (
    <section className="talk">
      <h3>Opinie i historia</h3>
      <form onSubmit={(e) => void add(e)}>
        <input aria-label="Twoja opinia" placeholder="Dopisz opinię" maxLength={2000} autoComplete="off" value={draft}
               onChange={(e) => setDraft(e.target.value)} />
        <button className="button" aria-disabled={opinion.isPending}>Dodaj</button>
      </form>
      {opinion.isError && <p className="danger" role="alert">{opinion.error.message}</p>}
      {history.data?.map((h, i) => (
        <p key={`${h.at}-${i}`} className={said(h) ? 'said' : undefined}>
          <b>{h.author ?? 'Ktoś'}</b> <span className="meta">{ago(warsawDay(h.at), today)}</span> <span>{text(h)}</span>
        </p>
      ))}
      {history.isError && !history.data && <p className="meta">Nie udało się wczytać historii. {history.error.message}</p>}
    </section>
  );
}
