import { useState } from 'react';
import { afterRender, focusCard } from '../../lib/focus';
import type { ScreenProps } from '../shell/screen';
import { CardPanel } from './CardPanel';
import { OpenCard } from './OpenCard';
import { Steps } from './Steps';

/** The card over a list, with the way to its neighbours in `order`. */
export function ListCard({ programme, order, ...props }: ScreenProps & { programme: string; order: string[] }) {
  const at = order.indexOf(programme);
  /** Whatever has just been decided may leave a filtered list; its place in it stays, so that one can go on from there. */
  const [place, setPlace] = useState(at);
  if (at >= 0 && at !== place) setPlace(at);

  function step(key: string) {
    props.go({ key }, true); // looking around is not a step to take back
    afterRender(focusCard);
  }
  return (
    <CardPanel programme={programme} title={props.rows.find((r) => r.key === programme)?.title} go={props.go} steps={place >= 0 && (
      <Steps at={at} of={order.length} previous={order[place - 1]} next={order[at < 0 ? place : place + 1]} onStep={step} />
    )}>
      <OpenCard {...props} />
    </CardPanel>
  );
}
