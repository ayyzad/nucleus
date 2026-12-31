/** Everyone here at once: which beliefs people share or dispute, who said it first, and who changed their mind. */
import Link from 'next/link';
import type { ReactNode } from 'react';
import type { Quote } from '@/lib/desk/types';
import { linksOf, type Item } from '@/lib/explore/model';
import { go, type Scope } from '@/lib/explore/scope';
import { day, itemAt, nameOf, plural } from './build';
import { Counts, GRADES, Hero, TURNS, type Box } from './Item';
import { Bands, share, Wide } from './Page';
import { Chip, Fx, Head, Ico, Leg, Panel, Row, Steps, Ticks } from './parts';
import { PeopleTable } from './tables';

type Side = 'agree' | 'disagree';
/** Words that say nothing about who is meant. */
const COMMON = new Set(['President', 'Both', 'They', 'That', 'This', 'While', 'These', 'Three']);

export function People({ s }: { s: Scope }) {
  const { x } = s, { quotes } = x.d.voices, sides = (k: string, side: Side) => [...new Set(linksOf(x, k, side).map(l => l.to).filter(o => /^(person|belief):/.test(o) && !(k.startsWith('belief:') && o.startsWith('belief:'))))];
  const beliefs = x.all.belief.map(i => ({ i, g: x.d.grades.find(g => g.id === i.id)!, agree: sides(i.key, 'agree'), disagree: sides(i.key, 'disagree') })).filter(b => b.agree.length + b.disagree.length).sort((a, b) => b.agree.length + b.disagree.length - a.agree.length - a.disagree.length);
  const yes = beliefs.reduce((n, b) => n + b.agree.length, 0), no = beliefs.reduce((n, b) => n + b.disagree.length, 0), who = new Set(beliefs.flatMap(b => [...b.agree, ...b.disagree])), top = [...beliefs].sort((a, b) => b.agree.length - a.agree.length)[0], checked = quotes.filter(q => q.turned && q.turned !== 'open');
  const boxes: Box[] = [];
  if (top?.agree.length) boxes.push({ icon: 'belief', label: 'Most shared belief', value: `${top.i.name}, ${top.agree.length} agree`, href: go(s, top.i) });
  if (checked.length) boxes.push({ icon: 'forecast', label: 'Past calls we could check', value: TURNS.map(([t, w]) => [checked.filter(q => q.turned === t).length, w] as const).filter(([n]) => n).map(([n, w]) => `${n} ${w}`).join(', ') });
  const views = (i: Item) => sides(i.key, 'agree').length + sides(i.key, 'disagree').length, all = [...x.all.person].sort((a, b) => views(b) - views(a)), last = panels(s, beliefs);
  return (
    <div className="x-grid" data-kind="person">
      <Hero icon="person" word="People" title="Who shares the same opinions" about="People we found in the news, and which beliefs they share. It is not a poll." boxes={boxes} sum={`${plural(yes + no, 'view')} from ${plural(who.size, 'person', 'people')}`}>
        {yes + no > 0 && <><div className="x-tw"><Ticks groups={[{ tone: 'agree', n: yes }, { tone: 'disagree', n: no }]} /></div><Counts list={[{ tone: 'agree', label: 'Agree', n: yes }, { tone: 'disagree', label: 'Disagree', n: no }]} /></>}
      </Hero>
      <Bands rows={[
        ...share(beliefs, 3).map(row => <Row key={row[0].i.key} cols={row.map(() => 1)}>{row.map(b => <BeliefPanel key={b.i.key} s={s} {...b} />)}</Row>),
        last.length > 0 && <Row cols={last.map(() => 1)}>{last}</Row>,
        <Wide key="all"><Head mark="person" title="Everyone here" right={`Most views first, all ${all.length}`} /><PeopleTable s={s} items={all} /></Wide>,
      ]} />
    </div>
  );
}

interface B { i: Item; g: { grade?: keyof typeof GRADES; opinion?: boolean; parts: { got: string }[]; first?: string; unlikely?: string }; agree: string[]; disagree: string[] }
/** One belief with everyone on either side of it. */
function BeliefPanel({ s, i, g, agree, disagree }: B & { s: Scope }) {
  const of = g.parts.filter(p => p.got !== 'unknown').length, got = g.parts.filter(p => p.got === 'yes').length;
  const side = (tone: Side, keys: string[]) => keys.length
    ? <><Fx tone={tone} mark={tone === 'agree' ? 'supports' : 'contradicts'} word={`${keys.length} ${tone === 'agree' ? (keys.length === 1 ? 'agrees' : 'agree') : keys.length === 1 ? 'disagrees' : 'disagree'}`} /><span className="x-one wrap">{keys.map(k => <Chip key={k} i={nameOf(s, k)} />)}</span></>
    : <><Fx tone="facts" mark="open" word={tone === 'agree' ? 'No one agrees' : 'No one disagrees'} /><p>{tone === 'agree' ? 'We found no one notable who says it clearly.' : 'We found no one who says the opposite.'}</p></>;
  return <Panel><Head mark="belief" title={i.name} right={g.grade ? `${GRADES[g.grade]}, ${got} of ${of}` : g.opinion ? 'No grade' : 'Not tested yet'} open={go(s, i)} /><div className="x-views-of"><Steps n={agree.length} of={agree.length + disagree.length} tone="agree" no="disagree" /><div>{side('agree', agree)}</div><div>{side('disagree', disagree)}</div></div></Panel>;
}

/** An item with a few lines about it, and one link below them. */
const Note = ({ i, children, leg }: { i: { icon: Item['icon']; name: string; href: string }; children?: ReactNode; leg: ReactNode }) => <li className="x-card note"><Ico n={i.icon} /><Link className="x-n" href={i.href} prefetch={false}>{i.name}</Link>{children && <p>{children}</p>}{leg}</li>;
function panels(s: Scope, beliefs: B[]): ReactNode[] {
  const { x } = s, { quotes } = x.d.voices, on = (q: Quote) => (q.on.length < 7 ? q.on : day(x, q.on.slice(0, 7))), mine = (b: string) => (q: Quote) => q.sides.some(o => o.belief === b);
  const first = beliefs.flatMap(b => { const q = quotes.filter(o => o.who === b.g.first).filter(mine(b.i.id)).sort((p, r) => p.on.localeCompare(r.on))[0]; return q ? [{ b, q }] : []; }).sort((p, r) => p.q.on.localeCompare(r.q.on));
  const changed = quotes.filter(q => q.changed && q.sides.length), odd = beliefs.filter(b => b.g.unlikely);
  const plain = (i: { icon: Item['icon']; name: string }) => ({ icon: i.icon, name: i.name });
  /** Those the sentence is about: by name, or else by what they lead. */
  const meant = (b: B) => { const text = b.g.unlikely!, keys = [...b.agree, ...b.disagree], named = keys.filter(k => text.includes(itemAt(s, k).name)), words = (text.match(/[A-Z][a-z]{3,}/g) ?? []).filter(w => !COMMON.has(w)); return named.length ? named : keys.filter(k => words.some(w => (itemAt(s, k).about ?? '').includes(w))); };
  return [
    first.length > 0 && <Panel key="first"><Head mark="date" title="Who said it first" note="The earliest quote we found for each belief" right={first.length} /><ul className="x-cards">{first.map(({ b, q }) => <Note key={b.i.key} i={nameOf(s, b.i)} leg={<Leg say={`${on(q)}, by`} i={plain(nameOf(s, `person:${q.who}`))} />} />)}</ul></Panel>,
    changed.length > 0 && <Panel key="changed"><Head mark="changed" tone="facts" title="Changed their mind" note="What they said before, and what they say now" right={changed.length} /><ul className="x-cards">{changed.map(q => <Note key={q.id} i={nameOf(s, `person:${q.who}`)} leg={<Leg say={q.sides[0].side === 'agree' ? 'agrees with' : 'disagrees with'} i={plain(nameOf(s, `belief:${q.sides[0].belief}`))} />}>{q.changed!.how}</Note>)}</ul></Panel>,
    odd.length > 0 && <Panel key="odd"><Head mark="quote" title="Opinions one would not expect" note="They rarely agree, or they speak against their own side" right={odd.length} /><ul className="x-cards">{odd.map(b => { const ks = meant(b), k = ks[0] ?? b.agree[0]; return <Note key={b.i.key} i={nameOf(s, b.i)} leg={<Leg say={b.agree.includes(k) ? 'shared by' : 'disputed by'} i={plain(nameOf(s, k))}>{ks.length > 1 && <span className="x-chip soft count">+{ks.length - 1}</span>}</Leg>}>{b.g.unlikely}</Note>; })}</ul></Panel>,
  ].filter(Boolean);
}
