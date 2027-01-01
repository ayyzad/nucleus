/** The news of one day as a text to read. Beside it, in one line each, what it was written from. */
import Link from 'next/link';
import { fmtDate } from '@/lib/format';
import { textOf, type Brief, type Note } from '@/lib/desk/types';
import { effectOf, itemOf } from '@/lib/explore/model';
import { go, to, type Scope } from '@/lib/explore/scope';
import { day, nameOf } from './build';
import { Fx, Head, Ico, Line, Lines, Panel, Row, Strip, Tie } from './parts';

export const newestFirst = (s: Scope) => [...s.x.d.briefs].sort((a, b) => b.on.localeCompare(a.on));

/** One line, and the item it matters to most: one it speaks for or against, or else the first. */
function Piece({ s, n }: { s: Scope; n: Note }) {
  const all = n.on.map(id => itemOf(s.x, id)).filter(k => k !== undefined).map(k => ({ k, e: effectOf(s.x, n.facts, k) })), top = all.find(o => o.e) ?? all[0], i = top && nameOf(s, top.e?.on ?? top.k);
  return (
    <li>
      <h3>{n.facts[0] ? <Link href={go(s, `facts/${n.facts[0]}`)} prefetch={false}>{n.title}</Link> : n.title}</h3>
      {i && (top.e ? <Fx tone={top.e.tone} mark={top.e.mark} word={top.e.word}><Link className="x-name" href={i.href!} prefetch={false}><Ico n={i.icon} /><span>{i.name}</span></Link></Fx> : <Tie say="about" i={i} />)}
    </li>
  );
}

/** How many other days stand under the text at once: the ones around this one, so every day can be reached. */
const FEW = 7;
export function BriefPage({ s, b }: { s: Scope; b: Brief }) {
  const all = newestFirst(s), at = all.indexOf(b), rest = all.filter(o => o !== b), from = Math.max(0, Math.min(at - 3, rest.length - FEW)), later = all[at - 1], earlier = all[at + 1];
  const list = (bs: Brief[]) => <Lines>{bs.map(o => <Line key={o.on} icon="brief" name={o.title} href={to(`briefs/${o.on}`)} right={day(s.x, o.on)} />)}</Lines>;
  const sides = [{ title: 'What changed', mark: 'progress' as const, notes: b.updates }, { title: 'New', mark: 'news' as const, notes: b.fresh }].filter(p => p.notes.length);
  return (
    <div className="x-grid" data-kind="brief">
      <Row cols={[2, 1]} className="x-brief">
        <Panel>
          <Head mark="brief" title={fmtDate(b.on)} right={(earlier || later) && <span className="x-days">{earlier && <Link href={to(`briefs/${earlier.on}`)}><Ico n="right" className="back" />{day(s.x, earlier.on)}</Link>}{later && <Link href={to(`briefs/${later.on}`)}>{day(s.x, later.on)}<Ico n="right" /></Link>}</span>} />
          <article className="x-story">
            <h1>{b.title}</h1>
            {b.lead && <p>{b.lead}</p>}
            {textOf(b).map(p => <section key={p.head}><h2>{p.head}</h2><p>{p.say}</p></section>)}
          </article>
          {rest.length > 0 && <div className="x-other"><Strip /><Head mark="date" title="Other days" right={rest.length} />{list(rest.slice(from, from + FEW))}</div>}
        </Panel>
        <Panel>{sides.map((p, n) => <div key={p.title}>{n > 0 && <Strip />}<Head mark={p.mark} title={p.title} right={p.notes.length} /><ul className="x-pieces">{p.notes.map(o => <Piece key={o.title} s={s} n={o} />)}</ul></div>)}</Panel>
      </Row>
    </div>
  );
}
