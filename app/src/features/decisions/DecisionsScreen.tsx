import { useEffect, useRef, useState } from 'react';
import { useDeciding } from '../../data/deciding';
import type { DecideTo, ItemRow } from '../../lib/contract';
import { focusCard, focusRow } from '../../lib/focus';
import { GROUP_PL, amount, capital, deadlineShort, queue, startText, toneOf } from '../../lib/queue';
import { closeCard } from '../../lib/route';
import { useWide } from '../../lib/useWide';
import { CardPanel } from '../card/CardPanel';
import { OpenCard } from '../card/OpenCard';
import type { ScreenProps } from '../shell/screen';

const TABS = ['ocena', 'zgoda', 'pytanie'] as const;
type Tab = (typeof TABS)[number];
const isTab = (state: string | null | undefined): state is Tab => TABS.includes(state as Tab);

const EMPTY: Record<Tab, [string, string]> = {
  ocena: ['Wszystko ocenione', 'Nowe programy pojawią się po przeglądzie Claude.'],
  zgoda: ['Nic nie czeka na zgodę', 'Programy trafiają tu z oceny.'],
  pytanie: ['Brak otwartych pytań', 'Programy trafiają tu z oceny.'],
};

const EMPTY_TITLE = 'queue-empty';
const focusEmpty = () => document.getElementById(EMPTY_TITLE)?.focus({ preventScroll: true });

/**
 * The queue beside the open card. The card always shows the programme from the address, whatever happens to it: only a
 * choice, the person's own decision or another screen changes it, never a refresh.
 */
export function DecisionsScreen(props: ScreenProps) {
  const { rows, today, route, go, isOwner } = props;
  const wide = useWide();
  const [tab, setTab] = useState<Tab>('ocena');
  const { returned } = useDeciding();
  const [aligned, setAligned] = useState('');
  const moved = useRef(false);

  // A programme opened from a link, or brought back, is shown in the tab it waits in.
  const opened = `${route.key} ${returned}`;
  if (opened !== aligned) {
    setAligned(opened);
    const state = rows.find((r) => r.key === route.key)?.state;
    if (isTab(state) && state !== tab) setTab(state);
  }

  const groups = queue(rows, tab, today);
  const first = groups[0]?.rows[0]?.key ?? null;
  const count = (state: Tab) => rows.filter((r) => r.item_type === 'program' && r.state === state).length;

  useEffect(() => { if (wide && !route.key && first) go({ key: first }, true); }, [wide, route.key, first, go]);
  useEffect(() => {
    if (moved.current) (route.key ? focusCard : focusEmpty)();
    moved.current = false;
  }, [route.key]);
  const shown = useRef<string | null>(null);
  useEffect(() => {
    shown.current = route.key;
    return () => { shown.current = null; };
  }, [route.key]);

  function open(key: string) {
    if (key === route.key) focusCard();
    else {
      moved.current = true;
      go({ key }, wide); // beside the queue looking around is not a step to take back
    }
  }

  function choose(next: Tab) {
    setTab(next);
    go({ key: wide ? queue(rows, next, today)[0]?.rows[0]?.key ?? null : null }, true);
  }

  // Taken from the order on screen when the button was pressed. Somebody who has moved on by themselves stays there.
  function onDecided(to: DecideTo): boolean {
    const order = groups.flatMap((g) => g.rows.map((r) => r.key));
    const at = order.indexOf(route.key ?? '');
    if (to === 'decyzja' || at < 0) return false;
    if (shown.current !== route.key) return true;
    const next = order[at + 1] ?? order[at - 1] ?? null;
    moved.current = true;
    if (next || wide) go({ key: next }, true);
    else closeCard(go);
    return true;
  }

  const card = route.key && <OpenCard {...props} onDecided={onDecided} />;
  const [nothing, why] = EMPTY[tab];
  return (
    <>
      <h1 className="vh" tabIndex={-1}>Decyzje</h1>
      <div className="two">
        <section className="col" aria-label="Kolejka">
          <div className="tabs" role="group" aria-label="Kolejka">
            {TABS.map((t) => (
              <button key={t} type="button" aria-pressed={t === tab} onClick={() => choose(t)}>
                {t === 'ocena' ? 'Do oceny' : t === 'pytanie' ? 'Pytania' : isOwner ? 'Twoja zgoda' : 'Czeka na zgodę'} <b>{count(t)}</b>
              </button>
            ))}
          </div>
          <div className="list">
            {groups.map(({ group, rows: programmes }) => (
              <section key={group} aria-label={GROUP_PL[group]}>
                <h2 className="gr">{GROUP_PL[group]}</h2>
                {programmes.map((row) => (
                  <QueueRow key={row.key} row={row} today={today} current={wide && row.key === route.key} onOpen={() => open(row.key)} />
                ))}
              </section>
            ))}
            {groups.length === 0 && <div className="empty"><h3 id={EMPTY_TITLE} tabIndex={-1}>{nothing}</h3><p>{why}</p></div>}
          </div>
        </section>
        {wide && card && (
          <article key={route.key} className="card" aria-label="Karta programu"
                   onKeyDown={(e) => { if (e.key === 'Escape') focusRow(route.key); }}>
            {card}
          </article>
        )}
      </div>
      {!wide && route.key && <CardPanel programme={route.key} go={go}>{card}</CardPanel>}
    </>
  );
}

function QueueRow({ row, today, current, onOpen }: { row: ItemRow; today: string; current: boolean; onOpen: () => void }) {
  return (
    <button type="button" className="row" data-key={row.key} aria-current={current || undefined} onClick={onOpen}>
      <span><strong>{row.title}</strong><span>{deadlineShort(row, today)}</span></span>
      <small><span>{[row.kind && capital(row.kind), amount(row)].filter(Boolean).join(', ')}</span><span className={toneOf(row, today)}>{startText(row, today)}</span></small>
    </button>
  );
}
