import { ITEM_TYPES, ITEM_TYPE_PL, PRIORITIES, PROGRAMME_STATUSES, STATUS_PL, TASK_STATUSES } from '../../lib/contract';
import type { ItemType, Priority, Status } from '../../lib/contract';
import type { Filters } from '../../lib/view';

function toggle<T>(list: T[], value: T): T[] {
  return list.includes(value) ? list.filter((v) => v !== value) : [...list, value];
}

interface Props { filters: Filters; owners: string[]; onChange: (next: Filters) => void; onReset: () => void }

export function FilterBar({ filters, owners, onChange, onReset }: Props) {
  const set = (patch: Partial<Filters>) => onChange({ ...filters, ...patch });
  const allStatuses: Status[] = [...PROGRAMME_STATUSES, ...TASK_STATUSES];

  return (
    <div className="filters">
      <input
        className="search"
        type="search"
        placeholder="Szukaj w nazwie, operatorze, notatce…"
        value={filters.text}
        onChange={(e) => set({ text: e.target.value })}
        aria-label="Szukaj"
      />

      <div className="chips" role="group" aria-label="Rodzaj">
        {ITEM_TYPES.map((t: ItemType) => (
          <button key={t} type="button" className="chip" aria-pressed={filters.types.includes(t)}
                  onClick={() => set({ types: toggle(filters.types, t) })}>
            {ITEM_TYPE_PL[t]}
          </button>
        ))}
      </div>

      <div className="chips" role="group" aria-label="Priorytet">
        {PRIORITIES.map((p: Priority) => (
          <button key={p} type="button" className="chip chip-tight" aria-pressed={filters.priorities.includes(p)}
                  onClick={() => set({ priorities: toggle(filters.priorities, p) })}>
            {p}
          </button>
        ))}
      </div>

      <select className="select" aria-label="Status"
              value={filters.statuses[0] ?? ''}
              onChange={(e) => set({ statuses: e.target.value ? [e.target.value as Status] : [] })}>
        <option value="">każdy status</option>
        {allStatuses.map((s) => <option key={s} value={s}>{STATUS_PL[s]}</option>)}
      </select>

      <select className="select" aria-label="Osoba"
              value={filters.owner ?? ''}
              onChange={(e) => set({ owner: e.target.value || null })}>
        <option value="">każda osoba</option>
        {owners.map((o) => <option key={o} value={o}>{o}</option>)}
      </select>

      <label className="switch">
        <input type="checkbox" checked={filters.withDeadlineOnly}
               onChange={(e) => set({ withDeadlineOnly: e.target.checked })} />
        <span>tylko z terminem</span>
      </label>

      <label className="switch">
        <input type="checkbox" checked={filters.hideDropped}
               onChange={(e) => set({ hideDropped: e.target.checked })} />
        <span>ukryj odpuszczone</span>
      </label>

      <button type="button" className="btn btn-quiet" onClick={onReset}>Wyczyść</button>
    </div>
  );
}
