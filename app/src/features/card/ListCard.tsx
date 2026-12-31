import { useState } from 'react';
import { afterRender, focusCard } from '../../lib/focus';
import type { ScreenProps } from '../shell/screen';
import { CardPanel } from './CardPanel';
import { OpenCard } from './OpenCard';
import { Steps } from './Steps';

/** The card over a list, with the way to its neighbours in `order`, past those that are folded `away`. */
export function ListCard({ programme, order, away = [], ...props }: ScreenProps & { programme: string; order: string[]; away?: string[] }) {
  const at = order.indexOf(programme);
  /** Whatever has just been decided may leave a filtered list; its place in it stays, so that one can go on from there. */
  const [place, setPlace] = useState(at);
  if (at >= 0 && at !== place) setPlace(at);
  const inSight = (key: string) => !away.includes(key);

  function step(key: string) {
    props.go({ key }, true); // looking around is not a step to take back
    afterRender(focusCard);
  }
  return (
    <CardPanel programme={programme} title={props.rows.find((r) => r.key === programme)?.title} go={props.go} steps={place >= 0 && (
      <Steps at={at} of={order.length} previous={order.slice(0, place).findLast(inSight)}
             next={order.slice(at < 0 ? place : place + 1).find(inSight)} onStep={step} />
    )}>
      <OpenCard {...props} />
    </CardPanel>
  );
}
