import { useEffect, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import { useDeciding } from '../../data/deciding';
import { STATES } from '../../lib/contract';
import type { DecideTo } from '../../lib/contract';
import { useDraft } from '../../lib/drafts';
import { focusCard, focusRow } from '../../lib/focus';
import { useFolded } from '../../lib/folded';
import { GROUP_PL, STATE_PL, answeredOn, inline, queue } from '../../lib/queue';
import { closeCard } from '../../lib/route';
import { useSlide } from '../../lib/slide';
import { useWide } from '../../lib/useWide';
import { CardPanel } from '../card/CardPanel';
import { OpenCard } from '../card/OpenCard';
import { Steps } from '../card/Steps';
import { ProgrammeTile } from '../programmes/ProgrammeTile';
import { Fold } from '../shell/Fold';
import { ToastSlot } from '../shell/Toast';
import { CheckIcon } from '../shell/icons';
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

/**
 * The queue beside the open card. The card always shows the programme from the address, whatever happens to it: only a
 * choice, the person's own decision or another screen changes it, never a refresh.
 */
export function DecisionsScreen(props: ScreenProps) {
  const { rows, today, route, go, isOwner } = props;
  const wide = useWide();
  const [last, remember] = useDraft(`${route.project} ostatnio otwarty`);
  /** Whoever comes back from another screen goes on with the programme they left, as long as it still waits. */
  const [left] = useState(() => rows.find((r) => r.key === last && isTab(r.state)));
  const [tab, setTab] = useState<Tab>(isTab(left?.state) ? left.state : 'ocena');
  const folding = useFolded(`${route.project} ${tab}`);
  const { returned, saving } = useDeciding();
  const [aligned, setAligned] = useState('');
  /** Where in the queue the open programme stands, or stood before it left: one goes on from there. */
  const [place, setPlace] = useState(0);
  const list = useRef<HTMLDivElement>(null);
  const moved = useRef(false);

  // A programme opened from a link, or brought back, is shown in the tab it waits in.
  const opened = `${route.key} ${returned}`;
  if (opened !== aligned) {
    setAligned(opened);
    const state = rows.find((r) => r.key === route.key)?.state;
    if (isTab(state) && state !== tab) setTab(state);
  }

  // What has just been decided stays in its place until it is saved, but nothing leads to it any more; nor to what is folded away.
  const groups = queue(rows, tab, today), keys = (some: typeof groups) => some.flatMap((g) => g.rows.map((r) => r.key));
  const order = keys(groups), away = keys(groups.filter((g) => folding.isFolded(GROUP_PL[g.group])));
  const at = order.indexOf(route.key ?? '');
  if (at >= 0 && at !== place) setPlace(at);
  const waits = (key: string) => !saving(key), free = (key: string) => waits(key) && !away.includes(key);
  const first = order.find(free) ?? order.find(waits) ?? null;
  const next = order.slice(at < 0 ? place : at + 1).find(free);
  const previous = order.slice(0, at < 0 ? place : at).findLast(free);
  const count = (state: Tab) => rows.filter((r) => r.item_type === 'program' && r.state === state).length;

  useSlide(list, order.join(), away.join());
  const resumed = useRef(left?.key ?? null);
  useEffect(() => {
    const back = resumed.current;
    resumed.current = null;
    if (route.key) remember(route.key);
    else if (wide && (back ?? first)) go({ key: back ?? first }, true);
    else if (back) list.current?.querySelector(`[data-key="${CSS.escape(back)}"]`)?.scrollIntoView({ block: 'center' });
  }, [wide, route.key, first, go, remember]);
  useEffect(() => { list.current?.querySelector('.row[aria-current]')?.scrollIntoView({ block: 'nearest' }); }, [route.key, tab]);
  useEffect(() => {
    if (!moved.current || (!route.key && order.length > 0)) return; // the last one is still being saved
    if (route.key) focusCard();
    else document.getElementById(EMPTY_TITLE)?.focus({ preventScroll: true });
    moved.current = false;
  }, [route.key, order.length]);

  function open(key: string) {
    if (key === route.key) { focusCard(); return; }
    moved.current = true;
    go({ key }, wide || route.key !== null); // looking around is not a step to take back, opening the card on a phone is
  }

  /** The arrows go through the queue without leaving it, and the card beside it follows. */
  function onArrow(event: KeyboardEvent<HTMLDivElement>) {
    const step = event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0;
    if (!step || !wide) return;
    event.preventDefault();
    const some = [...event.currentTarget.querySelectorAll<HTMLElement>('.fold, .row:not([aria-busy])')], from = some.indexOf(event.target as HTMLElement);
    const row = (step > 0 ? some.slice(from + 1) : some.slice(0, Math.max(from, 0)).reverse()).find((e) => e.dataset.key);
    if (!row?.dataset.key) return;
    row.focus();
    go({ key: row.dataset.key }, true);
  }

  /** Beside the list its first programme opens by itself. */
  function choose(tab: Tab) {
    setTab(tab);
    go({ key: null }, true);
  }

  function onDecide(to: DecideTo): boolean {
    if (to === 'decyzja' || at < 0) return false;
    const after = next ?? previous ?? [...order.slice(at + 1), ...order.slice(0, at)].find(waits) ?? null;
    const hidden = groups.find((g) => folding.isFolded(GROUP_PL[g.group]) && g.rows.some((r) => r.key === after));
    if (hidden) folding.turn(GROUP_PL[hidden.group]); // nothing else is left in sight: the next part comes back, or the topmost one
    moved.current = true;
    if (after || wide) go({ key: after }, true);
    else closeCard(go);
    return true;
  }

  const steps = order.length > 0 && <Steps at={at} of={order.length} previous={previous} next={next} arrows={wide} onStep={open} />;
  const [title, why] = EMPTY[tab];
  const done = tab === 'ocena' ? answeredOn(rows, today) : [];
  const sums = STATES.map((s): [string, number] => [inline(STATE_PL[s]), done.filter((r) => r.state === s).length]).filter(([, n]) => n > 0);
  const nothing = order.length === 0 && !route.key && (
    <div className="empty">
      <CheckIcon />
      <h2 id={EMPTY_TITLE} tabIndex={-1}>{title}</h2>
      {done.length > 0 && <p><b>Dziś ocenione: {done.length}</b><br />{sums.map(([what, n]) => `${what} ${n}`.replaceAll(' ', '\u00a0')).join(', ')}</p>}
      <p>{why}</p>
      {isOwner && tab !== 'zgoda' && count('zgoda') > 0 && (
        <p className="ways">
          <button type="button" className="button" onClick={() => { moved.current = true; choose('zgoda'); }}>Czekają na Twoją zgodę: {count('zgoda')}</button>
        </p>
      )}
    </div>
  );
  return (
    <>
      <h1 className="vh" tabIndex={-1}>Decyzje</h1>
      <div className="two">
        <section className="queue" aria-label="Kolejka">
          <div className="tabs" role="group" aria-label="Kolejka">
            {TABS.map((t) => (
              <button key={t} type="button" className={isOwner && t === 'zgoda' && count(t) > 0 ? 'mine' : undefined} aria-pressed={t === tab}
                      onClick={() => choose(t)}>
                {t === 'ocena' ? 'Do oceny' : t === 'pytanie' ? 'Pytania' : isOwner ? 'Twoja zgoda' : 'Czeka na zgodę'} <b>{count(t)}</b>
              </button>
            ))}
          </div>
          <div className="list" ref={list} onKeyDown={onArrow}>
            {groups.map(({ group, rows: programmes }) => (
              <section key={group} aria-label={GROUP_PL[group]}>
                <h2 className="part">
                  <Fold name={GROUP_PL[group]} order={group === 'ciagly' || group === 'nieznany' ? 'od najlepszych' : undefined}
                        rows={programmes} folding={folding} open={route.key} />
                </h2>
                {!folding.isFolded(GROUP_PL[group]) && programmes.map((row) => (
                  <ProgrammeTile key={row.key} row={row} today={today} current={wide && row.key === route.key} saving={saving(row.key)}
                                 onOpen={() => open(row.key)} />
                ))}
              </section>
            ))}
            {!wide && nothing}
          </div>
          {wide && <ToastSlot place="queue" />}
        </section>
        {wide && (route.key ? (
          <article key={route.key} className="card" aria-label="Karta programu"
                   onKeyDown={(e) => { if (e.key === 'Escape') focusRow(route.key); }}>
            <OpenCard {...props} steps={steps} onDecide={onDecide} />
          </article>
        ) : nothing)}
      </div>
      {!wide && route.key && (
        <CardPanel programme={route.key} title={rows.find((r) => r.key === route.key)?.title} go={go} steps={steps}>
          <OpenCard {...props} onDecide={onDecide} />
        </CardPanel>
      )}
    </>
  );
}
