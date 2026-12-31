/** An item in one of its three views. */
import type { ReactNode } from 'react';
import type { Item } from '@/lib/explore/model';
import type { Scope } from '@/lib/explore/scope';
import { Explore, Top } from './Item';
import { ItemMap } from './Map';
import { mainOf, Page, Touches } from './Page';

export function ItemPage({ s, i, side }: { s: Scope; i: Item; side?: ReactNode }) {
  if (s.view === 'map') return <div className="x-grid" data-kind={i.kind}><ItemMap s={s} i={i} /></div>;
  return <div className="x-grid" data-kind={i.kind}><Top s={s} i={i} side={side} />{s.view === 'page' ? <Page s={s} i={i} /> : i.kind === 'fact' ? <FactExplore s={s} i={i} /> : <Explore s={s} i={i} />}</div>;
}

/** What a piece of news touches, and then where the most important of those leads. */
function FactExplore({ s, i }: { s: Scope; i: Item }) {
  const m = mainOf(s, i);
  return <><Touches s={s} i={i} />{m && <Explore s={s} i={m} only={g => !['bull', 'bear', 'supports', 'contradicts', 'more', 'less', 'facts'].includes(g)} />}</>;
}
