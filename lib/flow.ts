/** Who is joined to whom across the chain. Links held by a plant, a design or a round count for the company behind it. */
import { capacityBars, pairings } from './focus';
import { fmtDate } from './format';
import { backersOf, chainRead, deals, type StageRead } from './invest';
import type { Model } from './model';
import type { EventRow, Relationship } from './types';

export type TieKind = 'supply' | 'funds' | 'rules' | 'ties' | 'rivals';
/** Runs from the supplier, funder or regulator to the other side. */
export interface Tie { from: string; to: string; kind: TieKind; fwd: boolean }
export interface Actor { id: string; name: string; ticker: string | null; /** Position of its step in the chain, -1 for government, -2 for a player beside the chain. */ step: number; /** Every step it counts at. */ steps: number[] }

const OVERSEER = new Set(['agency', 'program', 'institution']);
const HOLDS = new Set(['OPERATES', 'OWNS', 'CONTROLS', 'DEVELOPS_REACTOR_MODEL']);

export function actors(m: Model, stages: StageRead[]): Map<string, Actor> {
  const out = new Map<string, Actor>();
  const add = (id: string, step: number) => { const n = m.nodeById.get(id)!; out.set(id, { id, name: n.short, ticker: n.ticker, step, steps: step < 0 ? [] : [step] }); };
  stages.forEach((s, i) => s.members.forEach(x => { const a = out.get(x.id); if (a) a.steps.push(i); else add(x.id, i); }));
  // one place on the page each: the step the rest of the site puts it at
  for (const a of out.values()) { const lane = stages.findIndex(s => s.id === m.laneOf(a.id)); if (a.steps.includes(lane)) a.step = lane; if (stages[a.step].kind === 'support') a.step = m.laneOf(a.id) === 'oversight' ? -1 : -2; }
  m.nodes.filter(n => OVERSEER.has(n.type) && n.lane === 'oversight' && !out.has(n.id)).forEach(n => add(n.id, -1));
  return out;
}

function kindOf(m: Model, r: Relationship, overseer: boolean): { kind: TieKind; flip: boolean } | null {
  const cat = m.catOf(r.type), side = m.lensOf(r, r.from_id);
  if (r.type === 'COMPETES_WITH') return { kind: 'rivals', flip: false };
  // a law or an agency that controls a company restricts it; it does not own it
  if (cat === 'regulatory' || (overseer && r.type === 'CONTROLS')) return { kind: 'rules', flip: false };
  if (r.type === 'BACKS_PROJECT' || r.type === 'PARTNERS_WITH' || r.type === 'TESTED_AT' || cat === 'ownership') return { kind: 'ties', flip: false };
  if (cat === 'funding') return { kind: 'funds', flip: false };
  // an agency that allots something oversees it; one that hands over its own uranium supplies it
  if (side === 'downstream') return { kind: overseer && !r.type.startsWith('SUPPLIES_') ? 'rules' : 'supply', flip: false };
  if (side === 'upstream') return { kind: 'supply', flip: true };
  return null;
}

export function ties(m: Model, who: Map<string, Actor>): Tie[] {
  const known = new Map<string, string | null>();
  /** The actor behind an id: itself, the company a round was raised by, or whoever runs or owns it. */
  const behind = (id: string, depth = 3): string | null => {
    if (who.has(id)) return id;
    if (known.has(id)) return known.get(id)!;
    const issuer = m.get(id).financing_details?.issuer_entity_id;
    let found = issuer && depth ? behind(issuer, depth - 1) : null;
    if (!issuer && depth) for (const r of m.rels.get(id)!) if (!found && r.to_id === id && HOLDS.has(r.type)) found = behind(r.from_id, depth - 1);
    known.set(id, found);
    return found;
  };
  const out = new Map<string, Tie>();
  for (const r of m.R) {
    if (r.properties.is_current === false || r.modality === 'historical') continue;
    const a = behind(r.from_id), b = behind(r.to_id);
    if (!a || !b || a === b) continue;
    const k = kindOf(m, r, who.get(a)!.step === -1);
    if (!k) continue;
    // a rule or an award always runs from the overseer, whichever way it was filed
    const flip = k.kind === 'rules' && who.get(a)!.step !== -1 && who.get(b)!.step === -1 ? true : k.flip;
    const [from, to] = flip ? [b, a] : [a, b];
    // links with no direction are the same link either way round
    const key = [k.kind, ...(k.kind === 'ties' || k.kind === 'rivals' ? [from, to].sort() : [from, to])].join('|'), had = out.get(key);
    if (had) had.fwd &&= m.isFwd(r); else out.set(key, { from, to, kind: k.kind, fwd: m.isFwd(r) });
  }
  return [...out.values()];
}

export interface Fact { label: string; main: string; sub: string; ticker?: string | null }
export interface FlowTopic {
  id: string; name: string; blurb: string; core: string[]; facts: Fact[];
  /** Open questions about a step nobody in the topic is at, by position in the chain. */
  missing: Record<number, { id: string; topic: string }>;
}
export interface FlowData {
  steps: { id: string; name: string; total: number }[];
  /** The steps beside the chain. */
  beside: { id: string; name: string; desc: string | null; ids: string[] }[]; actors: Actor[]; ties: Tie[];
  /** First the ones offered as buttons, then the rest. */
  topics: FlowTopic[]; featured: number;
  /** `backers` holds investors and lenders, who have no step of their own and so are not drawn. */
  about: Record<string, { desc: string | null; backers: { id: string; name: string; lead: boolean }[]; next: { date: string; label: string } | null; /** An open question about where its supply comes from. */ ask: { id: string; topic: string } | null; /** What was searched for and not found, and where. */ sought: Record<string, string> }>;
}

export const tonnes = (unit: string) => (/^MTU/.test(unit) ? 'tonnes' : unit);
export const cash = (n: number) => (n >= 1e9 ? `$${+(n / 1e9).toFixed(2)}B` : `$${Math.round(n / 1e6)}M`);
const when = (e: EventRow) => fmtDate(e.start, e.precision);
const names = (xs: string[], max = 2) => (xs.length > max ? `${xs.slice(0, max).join(', ')} and ${xs.length - max} more` : [xs.slice(0, -1).join(', '), xs.at(-1)].filter(Boolean).join(' and '));

/** Everything the chain and the web draw. */
export function flowData(m: Model): FlowData {
  const stages = chainRead(m), who = actors(m, stages), all = ties(m, who), o = m.ind.overview;
  const plays = (id: string) => (who.get(id)?.step ?? -1) >= 0;
  const awards = deals(m).filter(d => !d.entity && d.amount), charts = m.ind.focus ? capacityBars(m, m.ind.focus) : [];
  const short = (id: string) => m.nodeById.get(id)!.short;

  // a topic about a step beside the chain has nothing to draw on the chain; it has a page of its own
  const apart = new Set(stages.filter(s => s.kind === 'support').map(s => m.ind.laneTopic?.[s.id]));
  const usable = m.topics.filter(t => t.core.filter(plays).length >= 3 && t.id !== 'whats_new' && !apart.has(t.id));
  const first = (o?.topics ?? usable.slice(0, 7).map(t => t.id)).flatMap(id => usable.filter(t => t.id === id));
  const topics = [...first, ...usable.filter(t => !first.includes(t))].map((t): FlowTopic => {
    const core = t.core.filter(id => who.has(id)), facts: Fact[] = [];
    const chart = charts.find(c => c.id === o?.capacity?.[t.id]), run = chart?.bars.filter(b => b.actual) ?? [];
    if (chart && run.length) facts.push({ label: 'Running today', main: `${chart.running} ${tonnes(chart.unit)} a year`, sub: names([...new Set(run.map(b => short(b.operator ?? b.entity)))]) });
    else { const ps = core.filter(plays); facts.push({ label: 'Players', main: String(ps.length), sub: `${ps.filter(id => who.get(id)!.ticker).length} listed` }); }
    const hub = hubOf(core, all, who);
    if (hub) facts.push({ label: 'Most supply deals', main: hub.name, ticker: hub.ticker, sub: `Supplies ${names([...new Set(all.filter(x => x.kind === 'supply' && x.from === hub.id).map(x => short(x.to)))], 4)}` });
    const won = awards.filter(d => t.coreSet.has(d.recipient));
    if (won.length) facts.push({ label: 'Awards on file', main: cash(won.reduce((s, d) => s + d.amount!, 0)), sub: names([...new Set(won.map(d => short(d.recipient)))], 3) });
    // people changing jobs only count when nothing else is due
    const due = m.upcoming.filter(e => t.coreSet.has(e.entity) && e.start >= m.asOf), next = due.find(e => e.type !== 'corporate') ?? due[0];
    if (next) facts.push({ label: 'Next date', main: when(next), sub: `${short(next.entity)}: ${next.label}` });

    const missing: FlowTopic['missing'] = {}, used = new Set<string>();
    stages.forEach((s, i) => {
      if (s.kind === 'support' || core.some(id => who.get(id)!.step === i)) return;
      const about = m.kb.open_gaps.filter(g => s.gaps.includes(g.id) && (g.subject_ids.some(id => t.coreSet.has(id)) || g.topic.toLowerCase().includes(t.name.toLowerCase())));
      const g = about.find(x => !used.has(x.id)) ?? about[0];
      if (g) { used.add(g.id); missing[i] = { id: g.id, topic: g.topic }; }
    });
    return { id: t.id, name: t.name, blurb: t.blurb, core, facts, missing };
  });

  const about: FlowData['about'] = {};
  for (const id of who.keys()) { const e = m.upcoming.find(x => x.entity === id && x.start >= m.asOf); about[id] = {
    desc: m.get(id).description, backers: backersOf(m, id).filter(b => b.group !== 'Government').sort((a, b) => +b.p.lead - +a.p.lead || +(a.group === 'Individuals') - +(b.group === 'Individuals') || b.p.rounds.length - a.p.rounds.length).map(b => ({ id: b.id, name: short(b.id), lead: b.p.lead })),
    ask: m.kb.open_gaps.filter(g => g.subject_ids.includes(id) && /suppl|provenance/i.test(`${g.category} ${g.topic}`)).sort((a, b) => +/provenance/i.test(b.category) - +/provenance/i.test(a.category)).map(g => ({ id: g.id, topic: g.topic }))[0] ?? null,
    sought: m.ind.picks.coverage?.checked[id]?.none ?? {},
    next: e ? { date: when(e), label: e.label } : null }; }
  const chain = stages.filter(s => s.kind !== 'support');
  return { steps: chain.map(s => ({ id: s.id, name: s.name, total: s.members.length })), beside: stages.filter(s => s.kind === 'support').map(s => ({ id: s.id, name: s.name, desc: m.get(s.id).description, ids: s.members.map(x => x.id) })), actors: [...who.values()], ties: all, topics, featured: first.length, about };
}

/** The player of a set that supplies the most others. */
export function hubOf(core: string[], all: Tie[], who: Map<string, Actor>): Actor | null {
  const n = (id: string) => new Set(all.filter(t => t.kind === 'supply' && t.from === id).map(t => t.to)).size;
  const best = core.filter(id => (who.get(id)?.step ?? -1) >= 0).map(id => ({ id, n: n(id) })).sort((a, b) => b.n - a.n)[0];
  return best?.n > 1 ? who.get(best.id)! : null;
}

/* ---------- What is on one drawing ---------- */
export interface Drawn { cols: { shown: string[]; more: number }[]; ties: Tie[]; core: Set<string> }

/** A topic's players and whoever they deal with directly at another step. `core` null means everyone. */
export function drawChain(d: FlowData, core: string[] | null, max = 13): Drawn {
  const who = new Map(d.actors.map(a => [a.id, a])), step = (id: string) => who.get(id)?.step ?? -1;
  const mine = new Set((core ?? d.actors.map(a => a.id)).filter(id => step(id) >= 0));
  const cross = d.ties.filter(t => (t.kind === 'supply' || t.kind === 'ties') && step(t.from) >= 0 && step(t.to) >= 0 && (t.kind === 'supply' || step(t.from) !== step(t.to)) && (mine.has(t.from) || mine.has(t.to)));
  const deg = new Map<string, number>();
  cross.forEach(t => [t.from, t.to].forEach(id => deg.set(id, (deg.get(id) ?? 0) + 1)));
  const cols = d.steps.map((_, i) => {
    const here = d.actors.filter(a => a.step === i && (mine.has(a.id) || deg.has(a.id))).sort((a, b) => +mine.has(b.id) - +mine.has(a.id) || (deg.get(b.id) ?? 0) - (deg.get(a.id) ?? 0) || a.name.localeCompare(b.name)).map(a => a.id);
    return { shown: here.slice(0, max), more: Math.max(0, here.length - max) };
  });
  // sit each name level with what it is joined to, so fewer lines cross
  const y = new Map<string, number>();
  const place = () => cols.forEach(c => c.shown.forEach((id, i) => y.set(id, (i + 1) / (c.shown.length + 1))));
  place();
  for (let k = 0; k < 6; k++) {
    for (const c of k % 2 ? [...cols].reverse() : cols) {
      const want = new Map(c.shown.map(id => { const near = cross.filter(t => t.from === id || t.to === id).map(t => y.get(t.from === id ? t.to : t.from)).filter((v): v is number => v != null); return [id, near.length ? near.reduce((s, v) => s + v, 0) / near.length : y.get(id)!]; }));
      c.shown.sort((a, b) => want.get(a)! - want.get(b)!);
      c.shown.forEach((id, i) => y.set(id, (i + 1) / (c.shown.length + 1)));
    }
  }
  return { cols, ties: cross.filter(t => y.has(t.from) && y.has(t.to)), core: mine };
}

/** What this player's customers buy from the steps before it, and from the steps between it and them. A reactor company buys the uranium, then has a fuel maker work on it, so the two are on one supply line although no contract joins them. */
export function throughCustomers(all: Tie[], id: string, step: (id: string) => number, side: 'before' | 'after' = 'before') {
  const mine = new Set(all.filter(t => t.kind === 'supply' && t.from === id).map(t => t.to));
  return all.filter(t => t.kind === 'supply' && t.from !== id && mine.has(t.to) && step(t.from) >= 0 && (side === 'before' ? step(t.from) < step(id) : step(t.from) > step(id) && step(t.from) < step(t.to)));
}

/** The links lit up for one name: everything it is tied to, its supply line in both directions, and who else works on what its customers buy. */
export function trace(all: Tie[], id: string, step: (id: string) => number): Set<Tie> {
  const out = new Set(all.filter(t => t.from === id || t.to === id));
  const walk = (at: string, up: boolean, seen: Set<string>) => {
    for (const t of all) {
      const next = up ? t.from : t.to;
      if (t.kind !== 'supply' || (up ? t.to : t.from) !== at || seen.has(next)) continue;
      out.add(t); seen.add(next); walk(next, up, seen);
    }
  };
  walk(id, true, new Set([id])); walk(id, false, new Set([id]));
  for (const t of throughCustomers(all, id, step)) { out.add(t); walk(t.from, true, new Set([t.from])); }
  throughCustomers(all, id, step, 'after').forEach(t => out.add(t));
  return out;
}

/* ---------- The panels under the chain ---------- */
export interface Runner { id: string; model: string | null; date: string; label: string; phase: EventRow['type']; fuel: { id: string | null; note: string }[]; raised: number | null; buyers: string[]; /** Would-be buyers it works with, without an order on file. */ partners: { id: string; note: string }[]; next: { date: string; label: string } | null; output: string | null }

/** Unlisted companies of the race topic, latest achievement first. */
export function race(m: Model): Runner[] {
  const o = m.ind.overview?.race, t = o && m.topicById.get(o.topic);
  if (!t) return [];
  const pairs = m.ind.focus ? pairings(m, m.ind.focus) : [], money = deals(m);
  const since = `${+m.asOf.slice(0, 4) - 1}${m.asOf.slice(4)}`;
  // a design in the topic brings its developer along
  const field = new Set(t.core.flatMap(id => [id, ...m.rels.get(id)!.filter(r => r.to_id === id && r.type === 'DEVELOPS_REACTOR_MODEL').map(r => r.from_id)]));
  return [...field].flatMap((id): Runner[] => {
    const e = m.get(id);
    if (e.entity_type !== 'company' || e.listing?.ticker) return [];
    const models = m.rels.get(id)!.filter(r => r.from_id === id && r.type === 'DEVELOPS_REACTOR_MODEL' && t.coreSet.has(r.to_id)).map(r => r.to_id), family = new Set([id, ...models]);
    const past = m.past.filter(x => family.has(x.entity) && x.start >= since);
    // a reactor test outranks a permit; fuel deliveries and applications still pending are neither
    const hit = past.find(x => x.type === 'technical_milestone' && /critical/i.test(x.label)) ?? past.find(x => x.type === 'regulatory' && /clear(ed|ance)|approved|granted|permit issued|issued .*(permit|licen)/i.test(x.label));
    if (!hit) return [];
    // the focus page knows only the developers of its own product, so deals are also read straight from the links
    const p = pairs.find(x => x.id === id), segments = m.ind.focus?.pairing.otherSegments, deal = (types: string[]) => [...new Set(m.R.filter(r => types.includes(r.type) && family.has(r.to_id) && r.modality !== 'historical' && !segments?.includes(r.properties.market_segment ?? '')).map(r => r.from_id))];
    const buyers = [...new Set([...(p?.buyers ?? []).map(x => x.id), ...deal(['OFFTAKES_POWER_FROM', 'DEPLOYS_REACTOR_MODEL'])])], fuel = p?.makers.length ? p.makers.map(x => (x.id === id ? { id: null, note: 'Plans its own' } : { id: x.id, note: x.note })) : deal(['FABRICATES_FUEL_FOR', 'SUPPLIES_FUEL']).map(x => ({ id: x, note: '' }));
    const raised = money.filter(d => d.recipient === id && d.entity && d.amount).reduce((s, d) => s + d.amount!, 0);
    const next = m.upcoming.find(x => family.has(x.entity) && x.start >= m.asOf);
    return [{
      id, model: models[0] ?? null, date: hit.start, label: hit.label.split('; source')[0], phase: hit.type, output: p?.output ?? null, raised: raised || null,
      fuel, buyers,
      partners: m.rels.get(id)!.filter(r => r.type === 'PARTNERS_WITH' && r.modality !== 'historical').map(r => ({ id: r.from_id === id ? r.to_id : r.from_id, note: r.properties.scope_note ?? '' })).filter(x => m.get(x.id).roles.some(q => o.buyerRoles?.includes(q)) && !buyers.includes(x.id)),
      next: next ? { date: when(next), label: next.label.split('; source')[0] } : null,
    }];
  }).sort((a, b) => b.date.localeCompare(a.date));
}

export interface Buildout {
  unit: string; running: number; announced: number; undated: number; makers: string[];
  cols: { key: string; label: string; note: string; total: number; parts: { maker: string; value: number; dated: boolean; names: string[] }[] }[];
}
/** The first capacity chart of the focus, added up year by year. What has no date is kept apart in the last column. */
export function buildout(m: Model): Buildout | null {
  type Bar = ReturnType<typeof capacityBars>[number]['bars'][number];
  const c = m.ind.focus ? capacityBars(m, m.ind.focus)[0] : null;
  if (!c || !c.bars.length) return null;
  const now = m.asOf.slice(0, 4), of = (b: Bar) => b.operator ?? b.entity;
  const year = (b: Bar) => (b.actual ? now : (b.metric.target_end_date ?? b.metric.target_start_date)?.slice(0, 4) ?? null);
  const size = (id: string) => c.bars.filter(b => of(b) === id).reduce((s, b) => s + b.value, 0);
  const makers = [...new Set(c.bars.map(of))].sort((a, b) => +c.bars.some(x => x.actual && of(x) === b) - +c.bars.some(x => x.actual && of(x) === a) || size(a) - size(b));
  const years = [...new Set([now, ...c.bars.map(year).filter((y): y is string => !!y)])].sort();
  const parts = (keep: (b: Bar) => boolean, dated: boolean) => makers.flatMap(k => { const bs = c.bars.filter(b => of(b) === k && keep(b)); return bs.length ? [{ maker: k, value: bs.reduce((s, b) => s + b.value, 0), dated, names: bs.map(b => b.label) }] : []; });
  const sum = (ps: { value: number }[]) => ps.reduce((s, p) => s + p.value, 0);
  const cols: Buildout['cols'] = years.map(y => { const ps = parts(b => { const v = year(b); return !!v && v <= y; }, true); return { key: y, label: y, note: y === now ? 'running' : 'target', total: sum(ps), parts: ps }; });
  const loose = parts(b => !year(b), false), undated = sum(loose);
  if (undated) { const ps = [...parts(b => !!year(b), true), ...loose]; cols.push({ key: 'none', label: 'No date given', note: 'if everything is built', total: sum(ps), parts: ps }); }
  return { unit: c.unit, running: c.running, announced: c.announced, undated, makers, cols };
}

export interface Lead { title: string; regions: string[]; note: string; rows: { name: string; /** The players from each region, in the order of `regions`. */ parts: string[][]; unknown: string[] }[]; world: { title: string; note: string } | null }
/** Where the players come from, step by step: the home country, each named region, and everyone else. */
export function lead(m: Model): Lead | null {
  const o = m.ind.overview, h = o?.home;
  if (!h) return null;
  const named = o.regions ?? [], areas = [[h.cc], ...named.map(r => r.ccs)];
  const rows = chainRead(m).filter(s => s.kind !== 'support').map(s => {
    const parts: string[][] = [...areas, []].map(() => []), unknown: string[] = [];
    for (const x of s.members) { const n = m.nodeById.get(x.id)!, i = areas.findIndex(a => a.includes(n.cc ?? '')); (!n.cc ? unknown : parts[i < 0 ? areas.length : i]).push(n.short); }
    return { name: s.name, parts, unknown };
  });
  // home has to outnumber everyone else together, even if every player with no country turned out to be foreign
  const behind = rows.filter(r => r.parts[0].length <= r.parts.slice(1).flat().length + r.unknown.length).map(r => r.name.toLowerCase().replace('triso', 'TRISO'));
  const title = !behind.length ? `${h.people} outnumber everyone else at every step` : behind.length <= 2 ? `${h.people} outnumber everyone else at every step except ${behind.join(' and ')}` : `${h.people} outnumber everyone else at ${rows.length - behind.length} of ${rows.length} steps`;
  const total = o.world && m.byId.get(o.world.stage)?.metrics.find(x => x.metric_key === o.world!.metric);
  const top = !total?.value ? [] : m.E.filter(e => e.id !== o.world!.stage).flatMap(e => { const x = e.metrics.find(q => q.unit === total.unit && q.metric_type === total.metric_type && q.status_kind !== 'target' && q.as_of_date?.slice(0, 4) === total.as_of_date?.slice(0, 4)); return x?.value ? [{ id: e.id, pct: Math.round((100 * x.value) / total.value!) }] : []; }).sort((a, b) => b.pct - a.pct).slice(0, 2);
  const abroad = top.length === 2 && top.every(x => m.nodeById.get(x.id)!.cc !== h.cc);
  return { title, regions: [h.name, ...named.map(r => r.name), named.length ? 'Rest of world' : 'Other countries'], note: named.flatMap(r => r.note ?? []).join(' '), rows, world: abroad ? { title: `But two foreign companies hold ${top[0].pct + top[1].pct}% of the world’s ${o.world!.noun}`, note: `${top.map(x => `${m.nodeById.get(x.id)!.short} ${x.pct}%`).join(' and ')}, ${total!.as_of_date!.slice(0, 4)}` } : null };
}
