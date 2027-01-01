/** An item in one of its three views. */
import type { ReactNode } from 'react';
import { homeOf, type Item } from '@/lib/explore/model';
import type { Scope } from '@/lib/explore/scope';
import { gradeOf } from '@/lib/explore/sides';
import { InArticles } from './Articles';
import { Belongs } from './Belongs';
import { Explore, Top } from './Item';
import { ItemMap } from './Map';
import { Bands, mainOf, Page, Touches } from './Page';
import { BothSides, Question } from './Stand';

export function ItemPage({ s, i, side }: { s: Scope; i: Item; side?: ReactNode }) {
  if (s.view === 'map') return <div className="x-grid" data-kind={i.kind}><Belongs to={homeOf(s.x, i)} /><ItemMap s={s} i={i} /></div>;
  return <div className="x-grid" data-kind={i.kind}><Belongs to={homeOf(s.x, i)} /><Top s={s} i={i} side={side} />{s.view === 'page' ? <Page s={s} i={i} /> : i.kind === 'fact' ? <FactExplore s={s} i={i} /> : i.kind === 'belief' ? <BeliefExplore s={s} i={i} /> : <Explore s={s} i={i} />}{(s.view === 'page' || i.kind !== 'belief') && <InArticles s={s} i={i} />}</div>;
}

/** What is still open about a belief, both sides of it, and then everything else it is linked to. */
function BeliefExplore({ s, i }: { s: Scope; i: Item }) {
  const g = gradeOf(s.x, i);
  return <><Bands rows={[g.question && <Question s={s} g={g} />]} /><BothSides s={s} i={i} brief /><InArticles s={s} i={i} /><Explore s={s} i={i} only={o => !['supports', 'contradicts', 'agree', 'disagree'].includes(o)} /></>;
}
/** What a piece of news touches, and then where the most important of those leads. */
function FactExplore({ s, i }: { s: Scope; i: Item }) {
  const m = mainOf(s, i);
  return <><Touches s={s} i={i} />{m && <Explore s={s} i={m} only={g => !['bull', 'bear', 'supports', 'contradicts', 'more', 'less', 'facts'].includes(g)} />}</>;
}
