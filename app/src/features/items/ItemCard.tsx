import { useState } from 'react';
import { PRIORITIES, STATUS_PL, STEPS, statusesFor } from '../../lib/contract';
import type { ItemRow, Priority, ProjectCode, SavePatch, Status } from '../../lib/contract';
import { daysLeftLabel, formatDay, stepsDone, urgency } from '../../lib/view';
import { useRemove } from './useItems';
import { useHistory } from './useItems';

interface Props {
  item: ItemRow;
  today: string;
  project: ProjectCode;
  onSave: (keys: string[], patch: SavePatch) => void;
}

export function ItemCard({ item, today, project, onSave }: Props) {
  const [open, setOpen] = useState(false);
  const level = urgency(item.deadline_on, today);
  const done = stepsDone(item);
  const isTask = item.item_type === 'zadanie';

  return (
    <article className={`row${open ? ' row-open' : ''}`} data-urgency={level ?? 'brak'}>
      <div className="row-main">
        <button type="button" className="row-open-btn" aria-expanded={open} onClick={() => setOpen(!open)}
                aria-label={open ? 'Zwiń szczegóły' : 'Rozwiń szczegóły'}>
          <span className="row-key">{item.key}</span>
          <span className="row-title">{item.title}</span>
        </button>

        <div className="row-meta">
          {item.priority && <span className={`pri pri-${item.priority}`}>{item.priority}</span>}
          {!isTask && (
            <span className="steps" title={`${done} z ${STEPS.length} kroków`}>
              <span className="steps-bar"><span className="steps-fill" style={{ inlineSize: `${(done / STEPS.length) * 100}%` }} /></span>
              <span className="steps-num">{done}/{STEPS.length}</span>
            </span>
          )}
          <span className="row-date">
            <time dateTime={item.deadline_on ?? undefined}>{formatDay(item.deadline_on) || '—'}</time>
            <small>{daysLeftLabel(item.deadline_on, today)}</small>
          </span>
        </div>
      </div>

      <div className="row-sub">
        <span className="row-operator">{item.operator ?? (item.added_by_hand ? 'dopisane ręcznie' : '')}</span>
        <span className="row-value">{item.value_text ?? ''}</span>
        <select className={`status status-${item.status ?? 'brak'}`} value={item.status ?? ''}
                aria-label={`Status: ${item.title}`}
                onChange={(e) => onSave([item.key], { status: (e.target.value || null) as Status | null })}>
          <option value="">bez statusu</option>
          {statusesFor(item.item_type).map((s) => <option key={s} value={s}>{STATUS_PL[s]}</option>)}
        </select>
        <input className="owner" type="text" placeholder="przypisz" defaultValue={item.owner ?? ''}
               aria-label={`Osoba: ${item.title}`}
               onBlur={(e) => { const v = e.target.value.trim(); if (v !== (item.owner ?? '')) onSave([item.key], { owner: v || null }); }} />
      </div>

      {open && <Details item={item} project={project} onSave={onSave} />}
    </article>
  );
}

function Details({ item, project, onSave }: { item: ItemRow; project: ProjectCode; onSave: Props['onSave'] }) {
  const history = useHistory(project, item.key);
  const facts: [string, string | null][] = [
    ['operator', item.operator], ['rodzaj', item.kind], ['zasięg', item.scope], ['kraj', item.country],
    ['wartość', item.value_text], ['wkład własny', item.contribution_text], ['pomoc publiczna', item.state_aid_text],
    ['dla kogo', item.eligibility], ['TRL', item.trl_text], ['konsorcjum', item.consortium_text],
    ['zobowiązania', item.obligations_text], ['otwarcie', item.opens_on], ['termin', item.deadline_note],
    ['czego brakuje', item.missing_info],
  ];

  const shown = facts.filter(([, v]) => v);

  return (
    <div className={`details${shown.length ? '' : ' details-one'}`}>
      <div className="details-facts">
        <dl>
          {shown.map(([label, value]) => (
            <div key={label}><dt>{label}</dt><dd>{value}</dd></div>
          ))}
        </dl>
        {(item.url || item.doc_url || item.folder_url) && (
          <p className="details-links">
            {item.url && <a href={item.url} target="_blank" rel="noreferrer">strona naboru</a>}
            {item.doc_url && <a href={item.doc_url} target="_blank" rel="noreferrer">dokumentacja</a>}
            {item.folder_url && <a href={item.folder_url} target="_blank" rel="noreferrer">nasz folder</a>}
          </p>
        )}
        {item.why && <p className="details-why"><strong>Dlaczego pasuje:</strong> {item.why}</p>}
        {item.blocker && <p className="details-why"><strong>Co blokuje:</strong> {item.blocker}</p>}
      </div>

      <div className="details-work">
        {item.item_type !== 'zadanie' && (
          <fieldset className="steps-list">
            <legend>Kroki</legend>
            {STEPS.map((step) => (
              <label key={step.key}>
                <input type="checkbox" checked={Boolean(item.steps?.[step.key.replace('step_', '')])}
                       onChange={(e) => onSave([item.key], { [step.key]: e.target.checked } as SavePatch)} />
                <span>{step.label}</span>
              </label>
            ))}
          </fieldset>
        )}

        <label className="field">
          <span>Priorytet</span>
          <select className="select" value={item.priority ?? ''}
                  onChange={(e) => onSave([item.key], { priority: (e.target.value || null) as Priority | null })}>
            <option value="">bez priorytetu</option>
            {PRIORITIES.map((p) => <option key={p} value={p}>{p}</option>)}
          </select>
        </label>

        <label className="field">
          <span>Nasz termin roboczy</span>
          <input type="date" defaultValue={item.working_deadline ?? ''}
                 onBlur={(e) => { if (e.target.value !== (item.working_deadline ?? '')) onSave([item.key], { working_deadline: e.target.value || null }); }} />
        </label>

        <label className="field">
          <span>Następny krok</span>
          <input type="text" defaultValue={item.next_step ?? ''} placeholder="co trzeba zrobić"
                 onBlur={(e) => { const v = e.target.value.trim(); if (v !== (item.next_step ?? '')) onSave([item.key], { next_step: v || null }); }} />
        </label>

        <label className="field field-wide">
          <span>Notatka</span>
          <textarea rows={3} defaultValue={item.note ?? ''} placeholder="ustalenia, pytania, numery spraw"
                    onBlur={(e) => { const v = e.target.value.trim(); if (v !== (item.note ?? '')) onSave([item.key], { note: v || null }); }} />
        </label>

        {item.added_by_hand && <RemoveItem project={project} itemKey={item.key} />}

        {history.data && history.data.length > 0 && (
          <div className="history">
            <h4>Historia statusu</h4>
            <ul>
              {history.data.map((h, i) => (
                <li key={i}>
                  <time dateTime={h.changed_at}>{h.changed_at.slice(0, 10)}</time>
                  {' '}{h.from_status ? `${STATUS_PL[h.from_status as Status] ?? h.from_status} → ` : ''}
                  {STATUS_PL[h.to_status as Status] ?? h.to_status}
                  {h.changed_by_name ? ` — ${h.changed_by_name}` : ''}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}

function RemoveItem({ project, itemKey }: { project: ProjectCode; itemKey: string }) {
  const [sure, setSure] = useState(false);
  const remove = useRemove(project);

  if (!sure) {
    return <button type="button" className="btn btn-quiet remove" onClick={() => setSure(true)}>Usuń tę pozycję</button>;
  }
  return (
    <p className="remove-sure">
      Usunąć „{itemKey}" z listy?
      <button type="button" className="btn btn-danger" disabled={remove.isPending}
              onClick={() => remove.mutate(itemKey)}>Usuń</button>
      <button type="button" className="btn btn-quiet" onClick={() => setSure(false)}>Zostaw</button>
    </p>
  );
}
