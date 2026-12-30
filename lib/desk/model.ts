/** The research with everything looked up once: what is known about each thing, and the graph of how things hang together. */
import type { EdgeCategory, LensGroup } from '@/industries/types';
import { shortName } from '@/lib/format';
import type { EntityType, GEdge, GNode, Kind } from '@/lib/types';
import type { Desk, Fact, Idea, Lead, Need, Outlook, Src, Thing, ThingType, Tie, View } from './types';

const KIND: Record<ThingType, Kind> = { company: 'private', topic: 'topic', person: 'person', agency: 'public', program: 'public', law: 'public', country: 'public', facility: 'asset' };
export const kindOf = (t: Pick<Thing, 'type' | 'ticker'>): Kind => (t.type === 'company' && t.ticker ? 'listed' : KIND[t.type]);
export const TYPE_LABEL: Record<ThingType, string> = { company: 'Companies', topic: 'Topics and needs', person: 'People', agency: 'Agencies', program: 'Programs', law: 'Laws and rules', country: 'Countries', facility: 'Plants and sites' };

/** Links the site draws itself: from an idea to its company and to the needs it rests on. */
const IDEA: Desk['world']['verbs'] = {
  IDEA_ABOUT: { say: 'is about', back: 'has the idea', cat: 'other', out: 'about', in: 'ideas' },
  RESTS_ON_NEED: { say: 'rests on', back: 'carries the idea', cat: 'other', out: 'about', in: 'ideas' },
};
const CATS: Omit<EdgeCategory, 'types'>[] = [
  { id: 'supply', label: 'Supplies and works on', color: '--c-supply' }, { id: 'demand', label: 'Needs and depends on', color: '--c-demand' }, { id: 'ownership', label: 'Owns and runs', color: '--c-ownership' },
  { id: 'funding', label: 'Funds', color: '--c-funding' }, { id: 'regulatory', label: 'Rules and controls', color: '--c-regulatory' }, { id: 'other', label: 'Ideas, partners and rivals', color: '--c-other' },
];

/** One date ahead or behind: an event, the check of an idea, or the day a decision is due. */
export interface Dated { key: string; on: string; what: string; guess: boolean; kind: 'event' | 'idea' | 'decide'; about: string[]; idea?: string; src: Src[] }

export interface DeskModel {
  d: Desk; sample: boolean; asOf: string;
  thing: Map<string, Thing>; fact: Map<string, Fact>; idea: Map<string, Idea>; lead: Map<string, Lead>; need: Map<string, Need>;
  /** By the thing they are about. */
  facts: Map<string, Fact[]>; ideas: Map<string, Idea[]>; leads: Map<string, Lead[]>; ties: Map<string, Tie[]>; views: Map<string, View[]>; outlook: Map<string, Outlook>;
  dates: Dated[];
  nodes: GNode[]; edges: GEdge[]; node: Map<string, GNode>;
  categories: EdgeCategory[]; lens: Record<string, { out: LensGroup; in: LensGroup }>;
}

const byKey = <T>(rows: T[], keys: (r: T) => string[]) => { const m = new Map<string, T[]>(); rows.forEach(r => new Set(keys(r)).forEach(k => { const at = m.get(k); if (at) at.push(r); else m.set(k, [r]); })); return m; };
const index = <T>(rows: T[], key: (r: T) => string) => new Map(rows.map(r => [key(r), r]));
const newest = <T extends { on: string }>(rows: T[]) => [...rows].sort((a, b) => b.on.localeCompare(a.on));

export function deskModel(d: Desk, sample = false): DeskModel {
  const { things, ties } = d.world, verbs = { ...d.world.verbs, ...IDEA }, ideas = [...d.ideas.ideas].sort((a, b) => b.since.localeCompare(a.since));
  const drawn: GEdge[] = [
    ...ties.map((t, i) => ({ id: `t${i}`, from: t.from, to: t.to, type: t.type, cat: verbs[t.type].cat, conf: t.conf, mod: t.state, fwd: t.state !== 'confirmed' && t.state !== 'historical', hub: false, note: t.note ?? null })),
    ...ideas.flatMap(i => [...(i.company ? [[i.company, 'IDEA_ABOUT'] as const] : []), ...i.needs.map(n => [n, 'RESTS_ON_NEED'] as const)].map(([to, type]) => ({ id: `i:${i.id}:${to}`, from: i.id, to, type, cat: 'other', conf: 'high' as const, mod: 'confirmed' as const, fwd: false, hub: false, note: null }))),
  ];
  const deg = new Map<string, number>();
  drawn.forEach(e => [e.from, e.to].forEach(id => deg.set(id, (deg.get(id) ?? 0) + 1)));
  const node = (x: { id: string; name: string; type: string; kind: Kind; ticker?: string; desc?: string }): GNode => ({
    id: x.id, name: x.name, short: shortName(x.name), type: x.type as EntityType, kind: x.kind, ticker: x.ticker ?? null, lane: '', stages: [], roles: [], group: x.type, cc: null, op: 'unknown', deg: deg.get(x.id) ?? 0, desc: x.desc ?? null, scopes: [], focus: false,
  });
  const nodes = [...things.map(t => node({ ...t, kind: kindOf(t), desc: t.about })), ...ideas.map(i => node({ id: i.id, name: i.title, type: 'idea', kind: 'idea', desc: i.claim }))];
  const dates: Dated[] = [
    ...d.dates.map((x, i) => ({ key: `d${i}`, on: x.on, what: x.what, guess: !!x.guess, kind: 'event' as const, about: x.about, src: x.src ?? [] })),
    ...ideas.filter(i => i.verdict !== 'rejected').flatMap(i => {
      const about = [i.company ?? i.id], src = i.next?.url ? [{ url: i.next.url }] : [];
      return [...(i.next ? [{ key: `n:${i.id}`, on: i.next.on, what: i.next.what, guess: !!i.next.guess, kind: 'idea' as const, about, idea: i.id, src }] : []), ...(i.decide ? [{ key: `c:${i.id}`, on: i.decide, what: `Decide on: ${i.title}`, guess: false, kind: 'decide' as const, about, idea: i.id, src: [] }] : [])];
    }),
  ].sort((a, b) => a.on.localeCompare(b.on) || a.what.localeCompare(b.what));
  return {
    d, sample, asOf: d.about.as_of,
    thing: index(things, t => t.id), fact: index(d.facts, f => f.id), idea: index(ideas, i => i.id), lead: index(d.ideas.leads, l => l.id), need: index(d.needs, n => n.thing),
    facts: byKey(newest(d.facts), f => f.about), ideas: byKey(ideas, i => [...(i.company ? [i.company] : []), ...i.needs]), leads: byKey(d.ideas.leads, l => [...l.companies, ...(l.need ? [l.need] : [])]),
    ties: byKey(ties, t => [t.from, t.to]), views: byKey(d.market.views, v => v.about), outlook: index(d.market.outlooks, o => o.thing), dates,
    nodes, edges: drawn, node: index(nodes, n => n.id),
    categories: CATS.map(c => ({ ...c, types: Object.entries(verbs).filter(([, v]) => v.cat === c.id).map(([k]) => k) })), lens: Object.fromEntries(Object.entries(verbs).map(([k, v]) => [k, { out: v.out, in: v.in }])),
  };
}

/** Pages on claude.ai stay closed to others until they are shared, so visitors get no links there. */
const shut = (url?: string) => !!url && hostOf(url) === 'claude.ai';
export const forVisitors = (d: Desk): Desk => ({
  ...d, reports: d.reports.filter(r => !shut(r.url)), studies: d.studies.map(({ page, ...s }) => (page && !shut(page) ? { ...s, page } : s)),
  programs: d.programs.map(p => ({ ...p, pages: p.pages.filter(x => !shut(x.url)) })), facts: d.facts.map(f => ({ ...f, src: f.src.filter(s => !shut(s.url)) })),
});

/** What the <Ent> link needs. */
export const entOf = (m: DeskModel, id: string) => { const n = m.node.get(id)!; return { id, name: n.name, kind: n.kind, ticker: n.ticker, focus: false }; };
/** The words for a link, read from one end. */
export const tieWords = (m: DeskModel, t: Tie, from: string) => { const v = m.d.world.verbs[t.type]; return t.from === from ? v.say : v.back; };
/** Not over yet on the day of the data. A date known only to the month counts until the month is over. */
export const ahead = (m: DeskModel, x: { on: string }) => x.on >= m.asOf.slice(0, x.on.length);
export const hostOf = (url: string) => { try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return url; } };
/** Text search over many words: every word has to be there. */
export const finder = (q: string) => { const words = q.toLowerCase().split(/\s+/).filter(Boolean); return (text: string) => { const t = text.toLowerCase(); return words.every(w => t.includes(w)); }; };
