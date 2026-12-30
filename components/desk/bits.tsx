/** Small pieces the research pages share: badges, sources, lists of facts and dates. */
import Link from 'next/link';
import type { ReactNode } from 'react';
import { fmtDate } from '@/lib/format';
import { entOf, hostOf, type Dated, type DeskModel } from '@/lib/desk/model';
import type { Against, Call, Fact, Found, Idea, Need, Result as Outcome, Src, Standing, Study, Verdict as Said } from '@/lib/desk/types';
import { DESK } from '@/lib/nav';
import { Tip } from '../controls';
import { Cell, Grid, Many } from '../layout';
import { HeadRow, Row, Table } from '../Table';
import { Ent } from '../ui';

const Mark = ({ tone, children }: { tone?: 'pos' | 'warn' | 'neg' | 'acc'; children: ReactNode }) => <span className={`badge${tone ? ` b-${tone}` : ''}`}>{children}</span>;
export const VERDICTS: Record<Said, { name: string; means: string; tone?: 'acc' | 'warn' }> = {
  candidate: { name: 'Candidate', means: 'Passed every check. Waiting for a decision.', tone: 'acc' }, watch: { name: 'On watch', means: 'Good enough to follow, but at least one check failed.', tone: 'warn' }, rejected: { name: 'Rejected', means: 'Looked at and turned down. Kept, so the score stays honest.' },
};
export const Verdict = ({ v }: { v: Said }) => <Mark tone={VERDICTS[v].tone}>{VERDICTS[v].name}</Mark>;
const RESULTS: Record<Outcome, [string, 'pos' | 'warn' | 'neg' | 'acc']> = { holds: ['Holds', 'pos'], partly: ['Partly', 'warn'], fails: ['Fails', 'neg'], open: ['Open', 'acc'] };
export const Result = ({ v }: { v: Outcome }) => <Mark tone={RESULTS[v][1]}>{RESULTS[v][0]}</Mark>;
export const WAYS: Record<Need['way'], [string, 'warn' | 'pos' | undefined]> = { pressed: ['Getting tighter', 'warn'], eased: ['Easing', 'pos'], mixed: ['Both ways', undefined] };
export const Way = ({ v }: { v: Need['way'] }) => <Mark tone={WAYS[v][1]}>{WAYS[v][0]}</Mark>;
const AGAINST: Record<Against, string> = { more: 'We expect more', less: 'We expect less', same: 'About the same', cannot_tell: 'Can’t tell' };
export const Versus = ({ v }: { v: Against }) => <Mark tone={v === 'more' ? 'pos' : v === 'less' ? 'neg' : undefined}>{AGAINST[v]}</Mark>;

export const STANDINGS: Record<Standing, [string, 'pos' | 'warn' | 'neg' | undefined]> = { for: ['Leans true', 'pos'], against: ['Leans false', 'neg'], mixed: ['Mixed', 'warn'], early: ['Too early', undefined] };
/** How someone's forecast stands: the outcome once it is known, our reading of the evidence until then. */
export const Stands = ({ c }: { c: Pick<Call, 'standing' | 'result'> }) => (c.result === 'open' ? <Mark tone={STANDINGS[c.standing][1]}>{STANDINGS[c.standing][0]}</Mark> : <Mark tone={c.result === 'came_true' ? 'pos' : 'neg'}>{c.result === 'came_true' ? 'Came true' : 'Did not happen'}</Mark>);
const FOUND: Record<Found, [string, 'pos' | 'warn' | 'neg']> = { holds: ['Holds', 'pos'], partly: ['Partly', 'warn'], changed: ['Changed', 'warn'], unsupported: ['Not supported', 'neg'] };
export const FoundMark = ({ v }: { v: Found }) => <Mark tone={FOUND[v][1]}>{FOUND[v][0]}</Mark>;

/** Where something was read. Pointing at one shows the words on that page. */
export function Cites({ src, max }: { src: Src[]; /** In a table: how many show before the row is open. */ max?: number }) {
  if (!src.length) return null;
  const one = (s: Src, i: number) => <Tip key={i} className="src" link={s.url} text={s.quote ? `“${s.quote}”` : s.url}>{hostOf(s.url)}</Tip>, more = max ? src.slice(max) : [];
  return <span className="cites">{src.slice(0, max).map(one)}{more.length > 0 && <><span className="src src-n">+{more.length}</span><span className="rest">{more.map(one)}</span></>}</span>;
}
/** The same names in a table: the first, and how many more until the row is open. */
export const ThingsCell = ({ m, ids }: { m: DeskModel; ids: string[] }) => (ids.length ? <Many>{ids.map(id => <Ent key={id} {...entOf(m, id)} />)}</Many> : <span className="none">–</span>);
export const Things = ({ m, ids }: { m: DeskModel; ids: string[] }) => <span className="tags ents">{ids.map(id => <Ent key={id} {...entOf(m, id)} />)}</span>;

export function Facts({ facts, empty = 'Nothing on file.' }: { facts: Fact[]; empty?: string }) {
  if (!facts.length) return <p className="empty">{empty}</p>;
  return (
    <ul className="rows">{facts.map(f => (
      <li className="ev" key={f.id}><span className="d num">{fmtDate(f.on)}</span>
        <div><p className="up">{f.text}</p><p>{f.sum && <span className="xs">Our own sum. </span>}<Cites src={f.src} /></p></div></li>
    ))}</ul>
  );
}
export const factsOf = (m: DeskModel, ids: string[]) => ids.map(id => m.fact.get(id)!);

const WHAT: Record<Dated['kind'], string> = { event: 'Event', idea: 'Checks an idea', decide: 'Decision' };
export function Dates({ m, rows, empty = 'No dates on file.' }: { m: DeskModel; rows: Dated[]; empty?: string }) {
  if (!rows.length) return <p className="empty">{empty}</p>;
  return (
    <ul className="rows">{rows.map(x => (
      <li className="ev" key={x.key}><span className="d num up">{x.guess ? `~ ${fmtDate(x.on)}` : fmtDate(x.on)}</span>
        <div><p className="up">{x.what}</p><p className="refs">{x.kind !== 'event' && <Link href={`${DESK}/ideas/${x.idea}`}>{WHAT[x.kind]}</Link>}{x.about.filter(id => !m.idea.has(id)).slice(0, 4).map(id => <Ent key={id} {...entOf(m, id)} />)}<Cites src={x.src} /></p></div></li>
    ))}</ul>
  );
}

export const money = (p: NonNullable<Idea['price']>) => new Intl.NumberFormat('en-US', { style: 'currency', currency: p.currency, maximumFractionDigits: p.at >= 1000 ? 0 : 2 }).format(p.at);
/** Ideas as cards: what it says, what it cost then, and what comes next. */
export const IdeaCards = ({ ideas }: { ideas: Idea[] }) => (
  <Grid cols={3} className="news">{ideas.map(i => (
    <Cell as="article" key={i.id}>
      <p className="xs muted num">{fmtDate(i.since)}{i.ticker && `, ${i.ticker}`}</p>
      <h3><Link prefetch={false} href={`${DESK}/ideas/${i.id}`}>{i.title}</Link></h3>
      <p className="so clip">{i.claim}</p>
      <dl>{i.price && <div><dt>Price then</dt><dd className="num">{money(i.price)}</dd></div>}{i.decide && <div><dt>Decide by</dt><dd>{fmtDate(i.decide)}</dd></div>}{i.next && <div><dt>Next check</dt><dd>{fmtDate(i.next.on)}, {i.next.what}</dd></div>}</dl>
    </Cell>
  ))}</Grid>
);
export const StudyTable = ({ rows }: { rows: Study[] }) => (
  <Table><thead><HeadRow><th>Question</th><th>Result</th><th>Answer</th><th>Date</th></HeadRow></thead><tbody>{rows.map(s => (
    <Row key={s.id}><td className="subj wide"><Link className="head-l" href={`${DESK}/studies/${s.id}`}>{s.title}</Link></td><td><Result v={s.result} /></td><td className="wide muted">{s.answer}</td><td className="num nowrap">{fmtDate(s.on)}</td></Row>
  ))}</tbody></Table>
);

/** Needs by how hard events push on them: tighter to the right, easing to the left. */
export function Pushes({ m, needs }: { m: DeskModel; needs: Need[] }) {
  const most = Math.max(1, ...needs.map(n => Math.abs(n.score)));
  return (
    <ul className="rows pushes">{needs.map(n => (
      <li key={n.thing}><Ent {...entOf(m, n.thing)} mark={false} /><Push score={n.score} most={most} /><span className="num xs muted">{n.events.length} {n.events.length === 1 ? 'event' : 'events'}</span></li>
    ))}</ul>
  );
}
export const Push = ({ score, most }: { score: number; most: number }) => <span className="push" role="img" aria-label={score < 0 ? `Easing, ${-score}` : `Tighter, ${score}`}><i className={score < 0 ? 'less' : ''} style={{ ['--w' as string]: `${50 * Math.min(1, Math.abs(score) / most)}%` }} /></span>;
