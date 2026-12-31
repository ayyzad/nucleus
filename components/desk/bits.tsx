/** Small pieces the pages of the Library share: badges, names, sources and lists of facts. */
import { fmtDate } from '@/lib/format';
import { hostOf, type DeskModel } from '@/lib/desk/model';
import type { Against, Fact, Result as Outcome, Src } from '@/lib/desk/types';
import type { MarkName } from '@/lib/explore/icons';
import { OF, type Group } from '@/lib/explore/model';
import { to } from '@/lib/explore/scope';
import { Tip } from '../controls';
import { Chip, Fx } from '../explore/parts';
import { Many } from '../layout';

type Look = [Group, MarkName, string];
const RESULTS: Record<Outcome, Look> = { holds: ['supports', 'supports', 'Holds'], partly: ['mentions', 'changed', 'Partly'], fails: ['contradicts', 'contradicts', 'Fails'], open: ['mentions', 'open', 'Open'] };
/** How a claim or a method did when it was tested. */
export const Result = ({ v }: { v: Outcome }) => { const [tone, mark, word] = RESULTS[v]; return <Fx tone={tone} mark={mark} word={word} />; };
const AGAINST: Record<Against, Look | string> = { more: ['bull', 'bull', 'We expect more'], less: ['bear', 'bear', 'We expect less'], same: 'About the same', cannot_tell: 'Not clear yet' };
export const Versus = ({ v }: { v: Against }) => { const a = AGAINST[v]; return typeof a === 'string' ? <span className="muted">{a}</span> : <Fx tone={a[0]} mark={a[1]} word={a[2]} />; };

/** Companies, topics and so on, each as its badge. In a closed row the first, and how many more. */
export const Things = ({ m, ids }: { m: DeskModel; ids: string[] }) => (ids.length ? <Many>{ids.map(id => { const t = m.thing.get(id)!; return <Chip key={id} i={{ icon: OF[t.type][1], name: t.name, href: to(`entities/${id}`) }} />; })}</Many> : <span className="none">–</span>);

/** Where something was read. Pointing at one shows the words on that page. */
export function Cites({ src, max }: { src: Src[]; /** In a table: how many show before the row is open. */ max?: number }) {
  if (!src.length) return null;
  const one = (s: Src, i: number) => <Tip key={i} className="src" link={s.url} text={s.quote ? `“${s.quote}”` : s.url}>{hostOf(s.url)}</Tip>, more = max ? src.slice(max) : [];
  return <span className="cites">{src.slice(0, max).map(one)}{more.length > 0 && <><span className="src src-n">+{more.length}</span><span className="rest">{more.map(one)}</span></>}</span>;
}

export function Facts({ facts }: { facts: Fact[] }) {
  return (
    <ul className="rows">{facts.map(f => (
      <li className="ev" key={f.id}><span className="d num">{fmtDate(f.on)}</span>
        <div><p className="up">{f.text}</p><p>{f.sum && <span className="xs">Our own sum. </span>}<Cites src={f.src} /></p></div></li>
    ))}</ul>
  );
}
export const factsOf = (m: DeskModel, ids: string[]) => ids.map(id => m.fact.get(id)!);
