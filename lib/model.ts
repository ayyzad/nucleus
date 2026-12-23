/**
 * Derived view of a knowledge base. Everything a page shows is computed here from the JSON and the
 * industry config, so nothing in the UI is specific to one industry.
 */
import type { Industry, LensGroup, TopicDef } from '@/industries/types';
import { roundLabel, shortName } from './format';
import type { Entity, EventRow, GEdge, GNode, Kind, Relationship, SrcLite } from './types';

const FACT = new Set(['confirmed', 'historical']);

export interface Lane { id: string; name: string; index: number; /** `support`: a step beside the chain that serves many others, such as transport. */ kind: 'stage' | 'demand' | 'support' | 'band' }
export interface Topic extends Omit<TopicDef, 'core'> { core: string[]; coreSet: Set<string>; reach: Set<string>; rels: Relationship[] }

/** Bands around the chain: not a step in it, but they decide who gets funded, licensed and led. */
export const BANDS: Lane[] = [
  { id: 'capital', name: 'Capital', index: 100, kind: 'band' },
  { id: 'oversight', name: 'Government, labs & programs', index: 101, kind: 'band' },
  { id: 'people', name: 'People & affiliations', index: 102, kind: 'band' },
];

export type Model = ReturnType<typeof build>;

const cache = new WeakMap<object, Model>(); // by the data itself, so a saved change builds a new model
const NO_ROUND = /^the (round was not stated|source does not name the round)\.?$/i;
export function getModel(ind: Industry): Model {
  let m = cache.get(ind.kb);
  if (!m) cache.set(ind.kb, (m = build(ind)));
  return m;
}

export function kindOf(e: Entity): Kind {
  switch (e.entity_type) {
    case 'stage': return 'stage';
    case 'person': return 'person';
    case 'investor': case 'financing_round': return 'capital';
    case 'agency': case 'institution': case 'program': case 'country': return 'public';
    case 'facility': case 'project': case 'product_model': case 'stock': case 'asset': return 'asset';
    default: return e.listing?.ticker ? 'listed' : 'private';
  }
}

function build(ind: Industry) {
  const { kb } = ind;
  const E = kb.entities, R = kb.relationships;
  const asOf = kb.meta.as_of;
  const byId = new Map(E.map(e => [e.id, e]));
  const get = (id: string) => byId.get(id)!;

  const rels = new Map<string, Relationship[]>(E.map(e => [e.id, []]));
  R.forEach(r => { rels.get(r.from_id)?.push(r); if (r.to_id !== r.from_id) rels.get(r.to_id)?.push(r); });
  const deg = (id: string) => rels.get(id)?.length ?? 0;

  /* ---------- lanes ---------- */
  const seq = (e: Entity) => e.metrics.find(m => m.metric_type === 'sequence_order')?.value ?? 0;
  const stageE = E.filter(e => e.entity_type === 'stage').sort((a, b) => seq(a) - seq(b));
  const beside = (id: string) => !!ind.supportStages?.includes(id);
  const lanes: Lane[] = [
    ...stageE.filter(e => !beside(e.id)).map((e, i): Lane => ({ id: e.id, name: e.name, index: i + 1, kind: 'stage' })),
    ...ind.demandLanes.map((d, i): Lane => ({ id: d.id, name: d.name, index: stageE.filter(e => !beside(e.id)).length + i + 1, kind: 'demand' })),
  ];
  lanes.push(...stageE.filter(e => beside(e.id)).map((e, i): Lane => ({ id: e.id, name: e.name, index: lanes.length + i + 1, kind: 'support' })));
  const stageN = new Map(lanes.filter(l => l.kind !== 'demand').map(l => [l.id, l.index]));

  const stagesOf = new Map<string, GNode['stages']>();
  R.forEach(r => {
    if (!stageN.has(r.to_id) || !ind.stageLinkTypes.includes(r.type) || stageN.has(r.from_id)) return;
    const list = stagesOf.get(r.from_id) ?? [];
    const found = list.find(s => s.id === r.to_id);
    if (found) found.planned &&= !FACT.has(r.modality);
    else list.push({ id: r.to_id, n: stageN.get(r.to_id)!, planned: !FACT.has(r.modality) });
    stagesOf.set(r.from_id, list.sort((a, b) => a.n - b.n));
  });

  const laneCache = new Map<string, string>();
  const directLane = (e: Entity): string | null => {
    const o = ind.picks.laneOverrides?.[e.id];
    if (o) return o;
    if (e.entity_type === 'stage') return e.id;
    const st = stagesOf.get(e.id);
    // a lab that tests fuel is still a lab
    if (st?.every(s => beside(s.id)) && ['agency', 'institution', 'program'].includes(e.entity_type)) return 'oversight';
    if (st?.length) { const own = st.filter(s => !beside(s.id)), at = own.length ? own : st, sure = at.filter(s => !s.planned); return (sure.length ? sure : at).at(-1)!.id; }
    if (e.entity_type === 'investor' || e.entity_type === 'financing_round') return 'capital';
    if (e.entity_type === 'person') return 'people';
    const demand = ind.demandLanes.find(d => e.roles.some(r => d.roles.includes(r)));
    if (demand) return demand.id;
    if (['agency', 'institution', 'program'].includes(e.entity_type)) return 'oversight';
    const hits = e.roles.map(r => ind.roleToLane[r]).filter(l => stageN.has(l)).sort();
    return hits.filter(h => !beside(h)).at(-1) ?? hits.at(-1) ?? null;
  };
  const OWNERSHIP = ['OPERATES', 'OWNS', 'DEVELOPS_REACTOR_MODEL', 'SITED_AT', 'CONTROLS'];
  const laneOf = (id: string): string => {
    if (laneCache.has(id)) return laneCache.get(id)!;
    const e = get(id);
    let lane = directLane(e);
    if (!lane) {
      // a plant sits with its operator; a parent company sits with what it owns
      for (const r of rels.get(id)!.filter(x => OWNERSHIP.includes(x.type))) {
        lane = directLane(get(r.from_id === id ? r.to_id : r.from_id));
        if (lane) break;
      }
    }
    laneCache.set(id, (lane ??= 'people'));
    return lane;
  };

  /* ---------- scopes ---------- */
  const scopeSets = ind.scopes.map(s => ({ id: s.id, label: s.label, ids: s.ids(kb, id => new Set(ind.picks.scopes?.[id])) }));
  const scopesOf = (id: string) => scopeSets.filter(s => s.ids.has(id)).map(s => s.id);

  const focusCore = new Set((ind.focus?.core(kb) ?? []).filter(id => byId.has(id)));

  /* ---------- graph ---------- */
  const groupOf = (e: Entity) => {
    if (e.entity_type !== 'company') return e.entity_type;
    return ind.companyGroups.find(([r]) => e.roles.includes(r))?.[1] ?? 'Other companies';
  };
  // the stage first, so a clipped label still says which round it is
  const shortOf = (e: Entity): string => {
    const f = e.financing_details;
    if (!f) return ind.picks.shortNames?.[e.id] ?? shortName(e.name);
    return `${roundLabel(f, rels.get(e.id)!.find(r => r.type === 'RAISED_FINANCING')?.properties.start_date)}, ${shortOf(get(f.issuer_entity_id))}`;
  };
  const node = (id: string): GNode => {
    const e = get(id);
    return {
      id, name: e.name, short: shortOf(e), type: e.entity_type, kind: kindOf(e),
      ticker: e.listing?.ticker ?? null, lane: laneOf(id), stages: stagesOf.get(id) ?? [], roles: e.roles, group: groupOf(e),
      cc: e.location?.country_code ?? null, op: e.status.operational_status, deg: deg(id), desc: e.description, scopes: scopesOf(id), focus: focusCore.has(id),
    };
  };
  const catByType = new Map(ind.edgeCategories.flatMap(c => c.types.map(t => [t, c.id] as const)));
  const catOf = (t: string) => catByType.get(t) ?? 'other';
  const isFwd = (r: Relationship) => !FACT.has(r.modality);
  /** "The round was not stated" is about one source. When another names the round, it would only contradict it. */
  const scopeNote = (r: Relationship) => {
    const note = r.properties.scope_note;
    const known = () => rels.get(r.from_id)!.some(x => x.from_id === r.from_id && byId.get(x.to_id)?.financing_details?.issuer_entity_id === r.to_id);
    return note && r.type === 'INVESTS_IN' && NO_ROUND.test(note) && known() ? null : note;
  };
  const edgeNote = (r: Relationship) => scopeNote(r) ?? r.properties.status_note ?? r.properties.role_title ?? r.properties.market_segment;
  const edge = (r: Relationship): GEdge => ({
    id: r.id, from: r.from_id, to: r.to_id, type: r.type, cat: catOf(r.type), conf: r.confidence, mod: r.modality, fwd: isFwd(r),
    hub: stageN.has(r.to_id) !== stageN.has(r.from_id), note: edgeNote(r) ?? null,
  });
  const nodes = E.map(e => node(e.id));
  const nodeById = new Map(nodes.map(n => [n.id, n]));
  const edges = R.map(edge);

  /** Nodes plus every link between them. */
  const subgraph = (ids: Iterable<string>) => {
    const s = new Set(ids);
    return { nodes: [...s].filter(id => nodeById.has(id)).map(id => nodeById.get(id)!), edges: edges.filter(e => s.has(e.from) && s.has(e.to)) };
  };

  /* ---------- sources ---------- */
  const src = (ids: string[]): SrcLite[] => ids.map(id => {
    const s = kb.sources[id];
    return { id, url: s?.url ?? null, title: s?.title ?? null, publisher: s?.publisher ?? null };
  });

  /* ---------- events ---------- */
  const events: EventRow[] = E.flatMap(e => e.dates.map((d): EventRow => ({
    id: d.id, entity: e.id, entityName: e.name, kind: kindOf(e), ticker: e.listing?.ticker ?? null, lane: laneOf(e.id),
    label: d.label, type: d.event_type, target: d.is_target, start: d.start_date, end: d.end_date, precision: d.date_precision,
    phase: d.end_date < asOf ? (d.is_target ? 'overdue' : 'past') : d.is_target || d.start_date > asOf ? 'upcoming' : 'past',
    scopes: scopesOf(e.id), focus: focusCore.has(e.id), sources: src(d.sources),
  })));
  const upcoming = events.filter(e => e.phase === 'upcoming').sort((a, b) => a.end.localeCompare(b.end) || a.start.localeCompare(b.start));
  const past = events.filter(e => e.phase === 'past').sort((a, b) => b.start.localeCompare(a.start));

  /* ---------- topics ---------- */
  const topics: Topic[] = ind.topics(kb).map(def => {
    const own = ind.picks.topics?.[def.id], t: TopicDef = own ? { ...def, blurb: own.blurb ?? def.blurb, core: () => [...def.core(), ...(own.ids ?? [])] } : def;
    const core = [...new Set(t.core().filter(id => byId.has(id)))];
    const coreSet = new Set(core);
    const tr = R.filter(r => coreSet.has(r.from_id) || coreSet.has(r.to_id));
    return { ...t, core, coreSet, rels: tr, reach: new Set([...core, ...tr.flatMap(r => [r.from_id, r.to_id])]) };
  }).filter(t => t.core.length);
  const added = ind.picks.changes;
  if (added) {
    const core = added.entities.filter(id => byId.has(id));
    const coreSet = new Set(core);
    const tr = R.filter(r => coreSet.has(r.from_id) || coreSet.has(r.to_id));
    if (core.length) topics.push({
      id: 'whats_new', group: 'Latest', name: `New in v${added.version}`, blurb: `Entities added since v${added.previous}.`,
      core, coreSet, rels: tr, reach: new Set([...core, ...tr.flatMap(r => [r.from_id, r.to_id])]),
    });
  }
  const topicById = new Map(topics.map(t => [t.id, t]));

  const lensOf = (r: Relationship, id: string): LensGroup => {
    const l = ind.lens[r.type];
    return l ? (r.from_id === id ? l.out : l.in) : 'partners';
  };

  return {
    ind, kb, asOf, E, R, S: kb.sources, byId, get, rels, deg, lanes, laneOf, stagesOf, stageE, scopeSets, scopesOf, focusCore,
    nodes, nodeById, edges, edge, subgraph, catOf, isFwd, edgeNote, scopeNote, src, events, upcoming, past, topics, topicById, lensOf,
  };
}
