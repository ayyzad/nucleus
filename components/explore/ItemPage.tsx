/** An item in one of its three views. */
import type { ReactNode } from 'react';
import type { Item } from '@/lib/explore/model';
import type { Scope } from '@/lib/explore/scope';
import { Explore, Top } from './Item';

export function ItemPage({ s, i, side }: { s: Scope; i: Item; side?: ReactNode }) {
  return <div className="x-grid" data-kind={i.kind}><Top s={s} i={i} side={side} /><Explore s={s} i={i} /></div>;
}
