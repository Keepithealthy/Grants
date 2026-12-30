import type { CSSProperties, ReactNode } from 'react';
import type { ItemRow, ProjectCode } from '../../lib/contract';
import { CARD_TITLE } from '../../lib/focus';
import {
  NOT_GIVEN, about, capital, checkedText, deadlineParts, formatDayYear, gaps, inline, notGiven, openingText, resultText, scores, sentences, startText, toneOf,
  workdays,
} from '../../lib/queue';
import { ExternalIcon } from '../shell/icons';
import { History } from './History';

interface CardProps {
  project: ProjectCode;
  row: ItemRow;
  today: string;
  /** Which one of the queue it is, and the way to its neighbours. */
  steps?: ReactNode;
  /** The decision; always in the same place, where the hand can stay. */
  bar?: ReactNode;
}

/** Everything known about a programme, in the order it is read when deciding. */
export function ProgrammeCard({ project, row, today, steps, bar }: CardProps) {
  return (
    <>
      <header className="card-head">
        <div>
          <h2 id={CARD_TITLE} tabIndex={-1}>{row.title}</h2>
          <p className="meta">{about(row)}</p>
        </div>
        {steps}
        <p className="links">
          <Outside href={row.url}>Strona naboru</Outside>
          <Outside href={row.doc_url}>Regulamin</Outside>
        </p>
      </header>
      {bar}
      <div className="card-body">
        {row.item_type === 'zgloszenie' ? <Application row={row} /> : <><Verdict row={row} /><Columns row={row} today={today} /></>}
        <History key={row.key} project={project} row={row} today={today} />
      </div>
    </>
  );
}

/** A link only when it is one: an address typed without http would lead back into the app. */
function Outside({ href, children }: { href: string | null; children: string }) {
  if (!href) return null;
  if (!/^https?:\/\//i.test(href)) return <span className="meta">{children}: {href}</span>;
  return <a className="link" href={href} target="_blank" rel="noopener noreferrer">{children}<ExternalIcon /></a>;
}

const Fact = ({ name, title, children }: { name: string; title?: string; children: ReactNode }) => <div><dt title={title}>{name}</dt><dd>{children}</dd></div>;
const Part = ({ name, className, children }: { name: string; className?: string; children: ReactNode }) => (
  <section className={className}><h3>{name}</h3>{children}</section>
);
const Bullets = ({ lines, none }: { lines: string[]; none?: string }) => (
  lines.length ? <ul>{lines.map((line) => <li key={line}>{line}</li>)}</ul> : <p className="none">{none}</p>
);
const given = (value: string | null) => (value ? inline(value) : <span className="none">{NOT_GIVEN}</span>);

/** What Claude says: what the programme would give us, and how well it fits, what it is worth and what chance we have. */
function Verdict({ row }: { row: ItemRow }) {
  const points = scores(row), unseen = row.added_by_hand && !row.assessment;
  if (!row.why && !row.assessment && !unseen) return null;
  return (
    <div className="verdict">
      {unseen ? <p className="why none">Claude jeszcze nie sprawdził tego programu.</p> : <p className="why">{row.why}</p>}
      {(row.assessment || points.length > 0) && (
        <dl className="rating">
          <Fact name="Ocena Claude"><b>{given(row.assessment)}</b></Fact>
          {points.map(([what, n]) => (
            <Fact key={what} name={capital(what)}><i style={{ '--points': n } as CSSProperties} />{n}<span className="vh"> z 5</span></Fact>
          ))}
        </dl>
      )}
    </div>
  );
}

/**
 * What programmes are compared by stands first in both columns, always in the same place: when and how much work, beside
 * how much and on what terms. Under it each column goes on as far as it has to: what stands in the way and what we would
 * take on, beside who can apply and what nobody knows yet.
 */
function Columns({ row, today }: { row: ItemRow; today: string }) {
  const [when, far] = deadlineParts(row, today), opening = openingText(row, today), checked = checkedText(row, today);
  const start = row.start_by && !(row.deadline_on && row.deadline_on < today) ? startText(row, today) : '';
  const earlier = row.past_applications;
  return (
    <div className="columns">
      <div>
        <dl className="facts">
          <Fact name="Termin">
            {far ? <><b>{when}</b>, {far}</> : opening && !row.deadline_on ? <b>{opening}</b> : given(when === NOT_GIVEN ? null : when)}
            {opening && row.deadline_on && <span className="meta">{opening}</span>}
          </Fact>
          <Fact name="Praca (szac.)" title="Szacunek Claude dla jednej osoby">
            {row.effort_days === null ? given(null) : <b>{workdays(row.effort_days)}</b>}
            {start && <>, <span className={toneOf(row, today)}>{start === 'za mało czasu' ? 'za mało czasu dla jednej osoby' : start}</span></>}
          </Fact>
        </dl>
        {(row.assessment || !row.added_by_hand) && <Part name="Co blokuje" className="blocks"><Bullets lines={sentences(row.blocker)} none="Nic nie znaleziono" /></Part>}
        {row.next_step && <Part name="Następny krok"><p>{row.next_step}</p></Part>}
        {row.obligations_text && <Part name="Zobowiązania i wykluczenia"><Bullets lines={sentences(row.obligations_text)} /></Part>}
        {(row.deadline_note || checked) && (
          <dl className="facts">
            {row.deadline_note && <Fact name="O terminie">{row.deadline_note}</Fact>}
            {checked && <Fact name="Sprawdzone">{checked}</Fact>}
          </dl>
        )}
      </div>
      <div>
        <dl className="facts">
          <Fact name="Kwota">{given(row.value_text)}</Fact>
          <Fact name="Wkład własny">{given(row.contribution_text)}</Fact>
          <Fact name="Rodzaj pomocy">{given(row.state_aid_text)}</Fact>
          {row.consortium_text && <Fact name="Konsorcjum">{inline(row.consortium_text)}</Fact>}
          {row.trl_text && <Fact name="TRL">{row.trl_text}</Fact>}
        </dl>
        <Part name="Kto może"><p>{row.eligibility ?? given(null)}</p></Part>
        <Part name="Czego nie wiemy" className="gaps"><Bullets lines={gaps(row)} none="Wszystko uzupełnione" /></Part>
        {(earlier.length > 0 || !notGiven(row.application_note)) && (
          <Part name="Wcześniejsze zgłoszenia">
            <ul>
              {earlier.map((a, i) => (
                <li key={`${a.key}-${i}`}>
                  {[a.edition, a.submitted_on && formatDayYear(a.submitted_on)].filter(Boolean).join(', ') || a.title}
                  {': '}{a.status === 'przygotowanie' || a.status === 'zlozone' ? 'w toku' : inline(resultText(a.status))}
                </li>
              ))}
              {!notGiven(row.application_note) && <li>{row.application_note}</li>}
            </ul>
          </Part>
        )}
      </div>
    </div>
  );
}

function Application({ row }: { row: ItemRow }) {
  return (
    <>
      {row.application_note && <p className="why">{row.application_note}</p>}
      {(row.submitted_on || row.next_step) && (
        <dl className="facts">
          {row.submitted_on && <Fact name="Złożone">{formatDayYear(row.submitted_on)}</Fact>}
          {row.next_step && <Fact name="Następny krok">{row.next_step}</Fact>}
        </dl>
      )}
    </>
  );
}
