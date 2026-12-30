import type { CSSProperties, ReactNode } from 'react';
import type { ItemRow, ProjectCode } from '../../lib/contract';
import { CARD_TITLE } from '../../lib/focus';
import {
  about, capital, checkedText, deadlineLong, formatDayYear, gaps, inline, notGiven, openingText, resultText, scores, sentences, startText, toneOf,
  workdays,
} from '../../lib/queue';
import { ExternalIcon } from '../shell/icons';
import { History } from './History';
import { Runway } from './Runway';

interface CardProps {
  project: ProjectCode;
  row: ItemRow;
  today: string;
  /** Which one of the queue it is, and the way to its neighbours. */
  steps?: ReactNode;
  /** The decision; always at the bottom of the card, where the hand can stay. */
  bar?: ReactNode;
}

/** Everything known about a programme, in the order it is read when deciding. */
export function ProgrammeCard({ project, row, today, steps, bar }: CardProps) {
  const application = row.item_type === 'zgloszenie';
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
        {application ? <Application row={row} /> : <><Verdict row={row} /><Facts row={row} today={today} /></>}
        <div className="rest">
          {!application && <Conditions row={row} />}
          <History key={row.key} project={project} row={row} today={today} />
        </div>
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

const Fact = ({ name, children }: { name: string; children: ReactNode }) => <div><dt>{name}</dt><dd>{children}</dd></div>;
const given = (value: string | null) => (value ? inline(value) : <span className="none">nie podano</span>);
const Bullets = ({ lines, none }: { lines: string[]; none?: string }) => (
  lines.length ? <ul>{lines.map((line) => <li key={line}>{line}</li>)}</ul> : <p className="none">{none}</p>
);

/** What a decision turns on: what it gives us, how good Claude thinks it is, what stands in the way and what comes first. */
function Verdict({ row }: { row: ItemRow }) {
  const points = scores(row);
  if (row.added_by_hand && !row.assessment) return <p className="verdict none">Claude jeszcze nie sprawdził tego programu.</p>;
  return (
    <div className="verdict">
      {row.why && <p className="why">{row.why}</p>}
      {(row.assessment || points.length > 0) && (
        <dl className="scores">
          {row.assessment && <Fact name="Ocena Claude">{row.assessment}</Fact>}
          {points.map(([what, n]) => (
            <Fact key={what} name={capital(what)}><i style={{ '--points': n } as CSSProperties} />{n}<span className="vh"> z 5</span></Fact>
          ))}
        </dl>
      )}
      <section className="blocks">
        <h3>Co blokuje</h3>
        <Bullets lines={sentences(row.blocker)} none="Nic nie znaleziono" />
      </section>
      {row.next_step && <section><h3>Następny krok</h3><p>{row.next_step}</p></section>}
    </div>
  );
}

/** What programmes are compared by; what is always of one size comes first. */
function Facts({ row, today }: { row: ItemRow; today: string }) {
  const deadline = deadlineLong(row, today), checked = checkedText(row, today), opening = openingText(row, today);
  return (
    <dl className="facts">
      <Fact name="Termin">
        {deadline !== 'nie podano' ? <span className="big">{deadline}</span> : !row.deadline_note && !opening && given(null)}
        {opening && <span className="opening">{capital(opening)}</span>}
        {row.deadline_note && <span className={deadline === 'nie podano' ? undefined : 'meta'}>{row.deadline_note}</span>}
      </Fact>
      <Fact name="Praca"><Work row={row} today={today} /></Fact>
      <Fact name="Kwota">{given(row.value_text)}</Fact>
      <Fact name="Wkład własny">{given(row.contribution_text)}</Fact>
      <Fact name="Rodzaj pomocy">{given(row.state_aid_text)}</Fact>
      {row.consortium_text && <Fact name="Konsorcjum">{inline(row.consortium_text)}</Fact>}
      {row.trl_text && <Fact name="TRL">{inline(row.trl_text)}</Fact>}
      {checked && <Fact name="Sprawdzone">{checked}</Fact>}
    </dl>
  );
}

function Work({ row, today }: { row: ItemRow; today: string }) {
  if (row.effort_days === null) return <>{given(null)}<Runway row={row} today={today} /></>;
  const start = row.start_by && !(row.deadline_on && row.deadline_on < today) ? startText(row, today) : '';
  return (
    <>
      {`${workdays(row.effort_days)} (szacunek)`}
      {start && <>, <span className={`nowrap ${toneOf(row, today)}`}>{start === 'za mało czasu' ? 'za mało czasu dla jednej osoby' : start}</span></>}
      <Runway row={row} today={today} />
    </>
  );
}

/** Who can apply and what they take on, what nobody knows yet, and how it went before. */
function Conditions({ row }: { row: ItemRow }) {
  const earlier = row.past_applications;
  return (
    <>
      <dl className="who"><Fact name="Kto może">{row.eligibility ?? given(null)}</Fact></dl>
      {row.obligations_text && <section><h3>Zobowiązania i wykluczenia</h3><Bullets lines={sentences(row.obligations_text)} /></section>}
      <section className="gaps">
        <h3>Czego nie wiemy</h3>
        <Bullets lines={gaps(row)} none="Wszystko uzupełnione" />
      </section>
      {(earlier.length > 0 || !notGiven(row.application_note)) && (
        <section>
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

function Application({ row }: { row: ItemRow }) {
  return (
    <>
      {row.application_note && <p className="verdict why">{row.application_note}</p>}
      {(row.submitted_on || row.next_step) && (
        <dl className="facts">
          {row.submitted_on && <Fact name="Złożone">{formatDayYear(row.submitted_on)}</Fact>}
          {row.next_step && <Fact name="Następny krok">{row.next_step}</Fact>}
        </dl>
      )}
    </>
  );
}
