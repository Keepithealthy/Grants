import type { ProjectCode } from '../../lib/contract';
import { useResources } from '../items/useItems';

export function ResourcesScreen({ project }: { project: ProjectCode }) {
  const resources = useResources(project);

  if (resources.isPending) return <p className="state">Wczytuję zasoby…</p>;
  if (resources.isError) return <p className="state state-stop">{(resources.error as Error).message}</p>;

  const rows = [...(resources.data ?? [])];

  return (
    <div className="resources">
      <p className="result-count">{rows.length} zasobów</p>
      {rows.map((r) => (
        <article className="resource" key={r.key}>
          <div className="resource-head">
            <h3>{r.url ? <a href={r.url} target="_blank" rel="noreferrer">{r.name}</a> : r.name}</h3>
            {r.usefulness !== null && (
              <span className="useful" title={`Przydatność ${r.usefulness} z 5`}>
                {'●'.repeat(r.usefulness)}<span className="useful-rest">{'●'.repeat(Math.max(0, 5 - r.usefulness))}</span>
              </span>
            )}
          </div>
          <p className="resource-type">{[r.resource_group, r.type_text, r.country].filter(Boolean).join(' — ')}</p>
          {r.purpose && <p className="resource-purpose">{r.purpose}</p>}
          {r.description && <p className="resource-desc">{r.description}</p>}
          {r.opportunity_keys.length > 0 && (
            <p className="resource-links">Dotyczy {r.opportunity_keys.length} naborów</p>
          )}
        </article>
      ))}
    </div>
  );
}
