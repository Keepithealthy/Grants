import { useMemo, useState } from 'react';
import { STATUS_PL } from '../../lib/contract';
import type { ProjectCode, SavePatch, Status } from '../../lib/contract';
import { EMPTY_FILTERS, applyFilters, countByStatus, groupByMonth, ownersOf, todayIso } from '../../lib/view';
import type { Filters } from '../../lib/view';
import { AddItem } from './AddItem';
import { FilterBar } from './Filters';
import { ItemCard } from './ItemCard';
import { useItems, useSave } from './useItems';

/** The order the header reads the counts out in: what needs a decision first, what is settled last. */
const HEADLINE_STATUSES: Status[] = ['wyjasnic', 'decyzja', 'przygotowanie', 'zlozone', 'przyznane', 'obserwuje'];

export function ItemsScreen({ project }: { project: ProjectCode }) {
  const items = useItems(project);
  const save = useSave(project);
  const [filters, setFilters] = useState<Filters>(EMPTY_FILTERS);
  const today = todayIso();

  const all = useMemo(() => items.data ?? [], [items.data]);
  const visible = useMemo(() => applyFilters(all, filters), [all, filters]);
  const groups = useMemo(() => groupByMonth(visible), [visible]);
  const counts = useMemo(() => countByStatus(all), [all]);
  const owners = useMemo(() => ownersOf(all), [all]);

  const onSave = (keys: string[], patch: SavePatch) => save.mutate({ keys, patch });

  if (items.isPending) return <p className="state">Wczytuję nabory…</p>;
  if (items.isError) return <p className="state state-stop">{(items.error as Error).message}</p>;

  return (
    <>
      <p className="tally">
        {HEADLINE_STATUSES.filter((s) => counts.get(s)).map((s, i, shown) => (
          <span key={s}>
            <strong>{counts.get(s)}</strong> {STATUS_PL[s]}{i < shown.length - 1 ? ', ' : '.'}
          </span>
        ))}
        {counts.size === 0 && 'Nic jeszcze nie ma statusu.'}
      </p>

      <FilterBar filters={filters} owners={owners} onChange={setFilters} onReset={() => setFilters(EMPTY_FILTERS)} />

      {save.isError && <p className="notice notice-stop">{(save.error as Error).message}</p>}

      <div className="list-head">
        <p className="result-count">
          {visible.length === all.length
            ? `${all.length} pozycji`
            : `${visible.length} z ${all.length} pozycji`}
        </p>
        <AddItem project={project} />
      </div>

      {visible.length === 0 && (
        <p className="state">Nic nie pasuje do tych filtrów. Zmień je albo wyczyść.</p>
      )}

      <div className="months">
        {groups.map((group) => (
          <section className="month" key={group.key}>
            <h2 className="month-name">
              {group.label}
              <small>{group.items.length}</small>
            </h2>
            <div className="month-rows">
              {group.items.map((item) => (
                <ItemCard key={item.key} item={item} today={today} project={project} onSave={onSave} />
              ))}
            </div>
          </section>
        ))}
      </div>
    </>
  );
}
