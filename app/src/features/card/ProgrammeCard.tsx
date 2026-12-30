import type { ReactNode } from 'react';
import type { ItemRow, ProjectCode } from '../../lib/contract';
import { CARD_TITLE } from '../../lib/focus';
import {
  about, blockers, checkedText, deadlineLong, formatDayYear, gaps, inline, notGiven, resultText, scores, startText, toneOf, workdays,
} from '../../lib/queue';
import { ExternalIcon } from '../shell/icons';
import { History } from './History';

interface CardProps {
  project: ProjectCode;
  row: ItemRow;
  today: string;
  /** The decision, between the name and the facts. */
  bar?: ReactNode;
}

/** Everything known about a programme, in the order it is read when deciding. */
export function ProgrammeCard({ project, row, today, bar }: CardProps) {
  const application = row.item_type === 'zgloszenie';
  const why = application ? row.application_note : row.why;
  return (
    <>
      <header className="hd">
        <h2 id={CARD_TITLE} tabIndex={-1}>{row.title}</h2>
        <div className="go">
          <Outside href={row.url}>Strona naboru</Outside>
          <Outside href={row.doc_url}>Regulamin</Outside>
        </div>
        <p className="meta">{about(row)}</p>
      </header>
      {bar}
      <div className="in">
        {why && <p className="why">{why}</p>}
        {application ? <ApplicationFacts row={row} /> : <ProgrammeFacts row={row} today={today} />}
        <History key={row.key} project={project} row={row} today={today} />
      </div>
    </>
  );
}

/** A link only when it is one: an address typed without http would lead back into the app. */
function Outside({ href, children }: { href: string | null; children: string }) {
  if (!href) return null;
  if (!/^https?:\/\//i.test(href)) return <span className="meta">{children}: {href}</span>;
  return <a className="a" href={href} target="_blank" rel="noopener noreferrer">{children}<ExternalIcon /></a>;
}

/** Two fields side by side, or one below another when a text is long enough to leave a hole next to its neighbour. */
function Facts({ facts, longest = 0 }: { facts: [string, ReactNode][]; longest?: number }) {
  return <dl className={longest > 100 ? 'one' : undefined}>{facts.map(([name, value]) => <Fact key={name} name={name}>{value}</Fact>)}</dl>;
}
const Fact = ({ name, children }: { name: string; children: ReactNode }) => <><dt>{name}</dt><dd>{children}</dd></>;

function ProgrammeFacts({ row, today }: { row: ItemRow; today: string }) {
  const given = (value: string | null) => (value ? inline(value) : 'nie podano');
  const deadline = deadlineLong(row, today);
  const checked = checkedText(row, today), rated = scores(row);
  const missing = gaps(row), blocking = blockers(row);
  const earlier = row.past_applications;
  const longest = Math.max(...[row.deadline_note, row.value_text, row.contribution_text, row.eligibility, row.state_aid_text]
    .map((text) => text?.length ?? 0));
  return (
    <>
      <Facts longest={longest} facts={[
        ['Termin', row.deadline_note && deadline === 'nie podano' ? row.deadline_note
          : <>{deadline}{row.deadline_note && <span className="meta note">{row.deadline_note}</span>}</>],
        ['Kwota', given(row.value_text)],
        ['Praca', <Work key="work" row={row} today={today} />],
        ['Wkład własny', given(row.contribution_text)],
        ['Kto może', row.eligibility ?? 'nie podano'],
        ['Rodzaj pomocy', given(row.state_aid_text)],
        ...(rated ? [['Ocena Claude', rated] as [string, ReactNode]] : []),
        ...(checked ? [['Sprawdzone', checked] as [string, ReactNode]] : []),
      ]} />
      <div className="cols">
        <section className="bl"><h3>Co blokuje</h3><Bullets lines={blocking} none="Nic nie znaleziono" /></section>
        <section className="un"><h3>Czego nie wiemy</h3><Bullets lines={missing} none="Wszystko uzupełnione" /></section>
      </div>
      {(earlier.length > 0 || !notGiven(row.application_note)) && (
        <section className="cols past">
          <h3>Wcześniejsze zgłoszenia</h3>
          <ul>
            {earlier.map((a, i) => (
              <li key={`${a.key}-${i}`}>
                {[a.edition, a.submitted_on && formatDayYear(a.submitted_on)].filter(Boolean).join(', ') || a.title}
                {': '}{a.status === 'przygotowanie' || a.status === 'zlozone' ? 'w toku' : inline(resultText(a.status))}
              </li>
            ))}
            {!notGiven(row.application_note) && <li>{row.application_note}</li>}
          </ul>
        </section>
      )}
    </>
  );
}

const Bullets = ({ lines, none }: { lines: string[]; none: string }) => (
  <ul>{(lines.length ? lines : [none]).map((line) => <li key={line}>{line}</li>)}</ul>
);

function Work({ row, today }: { row: ItemRow; today: string }) {
  if (row.effort_days === null) return 'nie podano';
  const days = `${workdays(row.effort_days)} (szacunek)`;
  const start = row.start_by && !(row.deadline_on && row.deadline_on < today) ? startText(row, today) : '';
  if (!start) return days;
  return <>{days}, <span className={`nw ${toneOf(row, today)}`}>{start === 'za mało czasu' ? 'za mało czasu dla jednej osoby' : start}</span></>;
}

function ApplicationFacts({ row }: { row: ItemRow }) {
  const facts: [string, ReactNode][] = [];
  if (row.submitted_on) facts.push(['Złożone', formatDayYear(row.submitted_on)]);
  if (row.next_step) facts.push(['Następny krok', row.next_step]);
  return facts.length > 0 && <Facts facts={facts} />;
}
