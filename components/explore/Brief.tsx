/** The news of one day on one page: what changed in things we follow, and what is new. */
import Link from 'next/link';
import { fmtDate } from '@/lib/format';
import type { Brief, Note } from '@/lib/desk/types';
import { effectOf, itemOf, source } from '@/lib/explore/model';
import { go, to, type Scope } from '@/lib/explore/scope';
import { day, nameOf, plural } from './build';
import { Hero } from './Item';
import { Bands } from './Page';
import { cx, Fx, Head, Ico, Line, Lines, Panel, Row, Tie } from './parts';

export const newestFirst = (s: Scope) => [...s.x.d.briefs].sort((a, b) => b.on.localeCompare(a.on));

function Piece({ s, n }: { s: Scope; n: Note }) {
  const keys = [...new Set(n.on.map(id => itemOf(s.x, id)))].filter(k => k !== undefined), pages = new Map(n.facts.map(f => source(s.x.m.fact.get(f)?.src)).filter(p => p !== null).map(p => [p.host, p]));
  return (
    <li>
      <h3>{n.facts[0] ? <Link href={go(s, `facts/${n.facts[0]}`)} prefetch={false}>{n.title}</Link> : n.title}</h3>
      <p>{n.say}</p>
      {keys.length > 0 && <span className="x-one wrap">{keys.map(k => {
        const e = effectOf(s.x, n.facts, k), i = nameOf(s, k);
        return e ? <Fx key={k} tone={e.group} mark={e.mark} word={e.word}><Link className="x-name" href={i.href} prefetch={false}><Ico n={i.icon} /><span>{i.name}</span></Link></Fx> : <Tie key={k} say="about" i={i} />;
      })}</span>}
      {pages.size > 0 && <span className="x-read">{[...pages.values()].map(p => <a key={p.host} className="x-src" href={p.url} target="_blank" rel="noopener noreferrer">{p.host}<Ico n="out" /></a>)}</span>}
    </li>
  );
}
const Pieces = ({ s, notes, title, mark }: { s: Scope; notes: Note[]; title: string; mark: 'progress' | 'news' }) => <Panel><Head mark={mark} title={title} right={notes.length} /><ul className="x-pieces">{notes.map(n => <Piece key={n.title} s={s} n={n} />)}</ul></Panel>;

/** Beside the brief itself. The rest stands below. */
const FEW = 5;
export function BriefPage({ s, b }: { s: Scope; b: Brief }) {
  const all = newestFirst(s), rest = all.slice(FEW), sides = [{ title: 'What changed', mark: 'progress' as const, notes: b.updates }, { title: 'New', mark: 'news' as const, notes: b.fresh }].filter(p => p.notes.length);
  const list = (bs: Brief[]) => <Lines>{bs.map(o => <Line key={o.on} icon={o === b ? 'right' : 'brief'} name={o.title} href={to(`briefs/${o.on}`)} right={day(s.x, o.on)} />)}</Lines>;
  return (
    <div className="x-grid" data-kind="brief">
      <Hero icon="brief" word="Brief" side={b.news && b.news !== b.on ? `News of ${day(s.x, b.news)}` : undefined} title={b.title} about={b.lead} boxes={[{ icon: 'date', label: 'Day', value: fmtDate(b.on) }, { icon: 'news', label: 'In it', value: [b.updates.length && plural(b.updates.length, 'update'), b.fresh.length && `${b.fresh.length} new`].filter(Boolean).join(', ') }]} sum={plural(all.length, 'brief')} mark="brief">{list(all.slice(0, FEW))}</Hero>
      <Bands rows={[
        <Row key="b" cols={sides.map(() => 1)} className="x-brief">{sides.map(p => <Pieces key={p.title} s={s} {...p} />)}</Row>,
        rest.length > 0 && <Row key="r" cols={[1]}><Panel fill={false}><Head mark="brief" title="Earlier briefs" right={rest.length} />{list(rest)}</Panel></Row>,
      ]} />
    </div>
  );
}
