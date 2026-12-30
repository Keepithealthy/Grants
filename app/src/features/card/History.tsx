import type { FormEvent } from 'react';
import { useAddOpinion, useHistory } from '../../data/grants';
import type { HistoryRow, ItemRow, ProjectCode } from '../../lib/contract';
import { useDraft } from '../../lib/drafts';
import { ago, decisionText, warsawDay } from '../../lib/queue';

const text = (h: HistoryRow): string => {
  if (h.kind === 'opinia' || h.kind === 'odpowiedz') return h.body ?? '';
  return h.kind === 'cofniecie' ? 'Cofa decyzję' : decisionText(h.to_status, h.body, h.from_status);
};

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
      {history.data?.map((h, i) => (
        <p key={`${h.at}-${i}`}><b>{h.author ?? 'Ktoś'}</b> <span className="meta">{ago(warsawDay(h.at), today)}</span> {text(h)}</p>
      ))}
      {history.isError && !history.data && <p className="meta">Nie udało się wczytać historii. {history.error.message}</p>}
      <form onSubmit={(e) => void add(e)}>
        <input aria-label="Twoja opinia" placeholder="Dopisz opinię" maxLength={2000} autoComplete="off" value={draft}
               onChange={(e) => setDraft(e.target.value)} />
        <button className="b" aria-disabled={opinion.isPending}>Dodaj</button>
      </form>
      {opinion.isError && <p className="bad" role="alert">{opinion.error.message}</p>}
    </section>
  );
}
