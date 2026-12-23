import type { Focus } from '@/industries/types';
import { listedWaysIn } from './invest';
import type { Model } from './model';
import type { GEdge, GNode, Metric } from './types';

export interface Party { id: string; note: string; fwd: boolean }
export interface PairRow {
  id: string; designs: string[]; output: string | null; status: string;
  makers: Party[]; inputs: Party[]; allocations: string[]; buyers: Party[]; listed: string[];
}

export interface CapacityBar { key: string; entity: string; operator: string | null; label: string; metric: Metric; value: number; actual: boolean }

export function capacityBars(m: Model, f: Focus) {
  return f.capacity.map(c => {
    const bars = c.rows.flatMap((r): CapacityBar[] => {
      const e = m.byId.get(r.entity);
      const x = e?.metrics.find(q => q.metric_key === r.metric && q.unit === c.unit && (!r.status || q.status_kind === r.status));
      const v = x?.value ?? x?.max_value;
      if (!e || !x || v == null) return [];
      const op = m.rels.get(e.id)!.find(q => q.to_id === e.id && q.type === 'OPERATES')?.from_id ?? null;
      return [{ key: `${e.id}:${x.id}`, entity: e.id, operator: op, label: r.label ?? e.name, metric: x, value: v, actual: x.status_kind === 'actual' }];
    });
    return {
      ...c, bars,
      running: bars.filter(b => b.actual).reduce((s, b) => s + b.value, 0),
      announced: bars.filter(b => !b.actual).reduce((s, b) => s + b.value, 0),
    };
  });
}

/** One row per developer that needs the focus product, with every sourced supplier and buyer. */
export function pairings(m: Model, f: Focus): PairRow[] {
  const p = f.pairing;
  const users = m.E.filter(e => (m.focusCore.has(e.id) && e.roles.some(r => p.userRoles.includes(r))) || p.extraUsers.includes(e.id));
  return users.map((u): PairRow => {
    const rs = m.rels.get(u.id)!;
    const designs = rs.filter(r => r.from_id === u.id && r.type === 'DEVELOPS_REACTOR_MODEL').map(r => r.to_id);
    const subs = rs.filter(r => r.from_id === u.id && r.type === 'OWNS').map(r => r.to_id);
    const family = new Set([u.id, ...designs, ...subs]);
    const uniq = (list: Party[]) => {
      const out = new Map<string, Party>();
      list.forEach(x => {
        const cur = out.get(x.id);
        out.set(x.id, cur ? { id: x.id, fwd: cur.fwd && x.fwd, note: [...new Set([cur.note, x.note].filter(Boolean))].join(', ') } : x);
      });
      return [...out.values()];
    };

    const makers: Party[] = [];
    // a plant is shown as the company that runs it
    const holder = (id: string) => m.rels.get(id)!.find(r => r.to_id === id && r.type === 'OPERATES')?.from_id ?? id;
    m.R.filter(r => p.makerTypes.includes(r.type) && family.has(r.to_id))
      .forEach(r => makers.push({ id: holder(r.from_id), note: r.modality === 'confirmed' ? '' : r.modality, fwd: m.isFwd(r) }));
    subs.filter(s => m.get(s).roles.some(r => p.makerRoles.includes(r))).forEach(s => makers.push({ id: s, note: 'owned', fwd: true })); // owning a maker does not prove it is supplying yet
    if (m.get(u.id).roles.some(r => p.makerRoles.includes(r))) makers.push({ id: u.id, note: 'in-house, planned', fwd: true });

    const inputs = m.R.filter(r => p.inputTypes.includes(r.type) && family.has(r.to_id) && !p.otherSegments?.includes(r.properties.market_segment ?? '')).map(r => ({ id: r.from_id, note: '', fwd: m.isFwd(r) }));
    const allocations = m.R.filter(r => p.allocationTypes.includes(r.type) && family.has(r.to_id))
      .map(r => `Round ${r.properties.program_round}${r.to_id === u.id ? '' : ` (${m.get(r.to_id).name})`}`);
    const buyers = [
      ...rs.filter(r => r.from_id === u.id && p.buyerTypes.includes(r.type) && !p.otherSegments?.includes(r.properties.market_segment ?? '')).map(r => ({ id: r.to_id, note: r.properties.unit_count ? `${r.properties.unit_count} units` : '', fwd: m.isFwd(r) })),
      ...m.R.filter(r => r.type === 'DEPLOYS_REACTOR_MODEL' && designs.includes(r.to_id)).map(r => ({ id: r.from_id, note: '', fwd: m.isFwd(r) })),
    ];

    const out = [u, ...designs.map(d => m.get(d))].flatMap(e => e.metrics).filter(x => x.metric_type === 'power_output_electric' && x.value != null);
    const spec = out.find(x => x.status_kind === 'static_spec') ?? out.find(x => /unit|output/.test(x.metric_key) && x.status_kind !== 'actual' && !/target$/.test(x.metric_key));
    const heat = [u, ...designs.map(d => m.get(d))].flatMap(e => e.metrics).find(x => x.metric_type === 'power_output_thermal' && x.value != null);
    const best = spec ?? out[0] ?? heat;
    return {
      id: u.id, designs, output: best ? `${best.value} ${best.unit}` : null, status: u.status.operational_status,
      makers: uniq(makers.sort((a, b) => +a.fwd - +b.fwd)), inputs: uniq(inputs), allocations, buyers: uniq(buyers),
      listed: u.listing?.ticker ? [u.id] : listedWaysIn(m, u.id).slice(0, 4).map(w => w.id),
    };
  }).sort((a, b) => (b.makers.length + b.inputs.length + b.buyers.length + b.allocations.length) - (a.makers.length + a.inputs.length + a.buyers.length + a.allocations.length));
}

/**
 * Who fuels whom, as columns: input, maker, developer, buyer.
 * A developer signs for its own input and has a maker turn it into fuel, so the contract joins the first column to the third.
 * The picture follows the material instead: it goes through the developer's maker, or through a card that says none is named.
 */
export function supplyFlow(m: Model, f: Focus) {
  const p = f.pairing, L = p.labels, rows = pairings(m, f).filter(r => r.makers.length + r.inputs.length + r.buyers.length), name = (id: string) => m.nodeById.get(id)!.short;
  const users = new Set(rows.map(r => r.id)), col = (k: 'inputs' | 'makers' | 'buyers', ...not: Set<string>[]) => new Set(rows.flatMap(r => r[k].map(x => x.id)).filter(id => !users.has(id) && !not.some(s => s.has(id))));
  const makers = col('makers'), inputs = col('inputs', makers), buyers = col('buyers', makers, inputs);
  const { nodes, edges } = m.subgraph([...inputs, ...makers, ...users, ...buyers]);
  const out = edges.filter(e => ['supply', 'demand', 'ownership'].includes(e.cat) && !(p.inputTypes.includes(e.type) && users.has(e.to))), trails: string[][] = [];
  const joined = (a: string, b: string) => out.some(e => (e.from === a && e.to === b) || (e.from === b && e.to === a));
  const add = (k: string, from: string, to: string, type: string, fwd: boolean, note: string | null) => out.push({ id: `p:${k}:${from}:${to}`, from, to, type, cat: m.catOf(type), conf: 'high', mod: fwd ? 'planned' : 'confirmed', fwd, hub: false, note });
  /** What goes from an input to a maker, and for whom: one line, however many developers it serves. */
  const legs = new Map<string, { from: string; to: string; fwd: boolean; users: string[]; notes: string[] }>(), blank: GNode[] = [];

  for (const r of rows) {
    const known = r.makers.filter(x => makers.has(x.id)), own = r.makers.some(x => x.id === r.id);
    // links that run through a plant, a design or a subsidiary are drawn between the companies
    known.forEach(x => { if (!joined(x.id, r.id)) add('mk', x.id, r.id, p.makerTypes[0], x.fwd, x.note || null); });
    r.buyers.forEach(x => { if (buyers.has(x.id) && !joined(x.id, r.id)) add('by', r.id, x.id, p.buyerTypes[0], x.fwd, x.note || null); });
    let through = known.map(x => x.id);
    const feeds = r.inputs.filter(x => inputs.has(x.id));
    if (!through.length && feeds.length) {
      const id = `none:${r.id}`;
      through = [id];
      blank.push({ ...m.nodeById.get(r.id)!, id, name: own ? `${name(r.id)} makes its own` : `No ${L.maker} named for ${name(r.id)}`, short: own ? 'Makes its own' : 'Not named yet', type: 'stage', kind: 'stage', ticker: null, focus: false, desc: null });
      add('mk', id, r.id, p.makerTypes[0], true, null);
    }
    feeds.forEach(x => through.forEach(to => {
      const key = `${x.id}>${to}`, leg = legs.get(key) ?? { from: x.id, to, fwd: true, users: [], notes: [] }, maker = known.find(k => k.id === to);
      // with several makers on file, nobody has said which of them gets this deal's material
      leg.fwd &&= x.fwd || !maker || maker.fwd || through.length > 1; leg.users.push(r.id);
      if (through.length > 1) leg.notes.push(`${name(r.id)} has ${through.length} makers, and the source does not say which one this goes to`);
      legs.set(key, leg);
    }));
    const starts: string[][] = feeds.length ? feeds.flatMap(x => through.map(t => [x.id, t, r.id])) : through.length ? through.map(t => [t, r.id]) : [[r.id]], ends = r.buyers.filter(x => buyers.has(x.id));
    trails.push(...starts.flatMap(s => (ends.length ? ends.map(b => [...s, b.id]) : [s])).filter(t => t.length > 1));
  }
  for (const g of legs.values()) {
    for (let i = out.length - 1; i >= 0; i--) if (out[i].from === g.from && out[i].to === g.to) out.splice(i, 1);
    add('in', g.from, g.to, p.inputTypes[0], g.fwd, [`Bought by ${g.users.map(name).join(' and ')}`, ...g.notes].join('. '));
    out.at(-1)!.say = `for ${g.users.map(name).join(', ')}`;
  }
  const columns = [{ id: 'in', title: L.input, ids: [...inputs] }, { id: 'mk', title: L.maker, ids: [...makers, ...blank.map(b => b.id)] }, { id: 'us', title: L.user, ids: [...users] }, { id: 'by', title: L.buyer, ids: [...buyers] }].map((c, i) => ({ ...c, title: `${i + 1}. ${c.title}` }));
  return { nodes: [...nodes, ...blank], edges: out as GEdge[], columns, trails };
}
