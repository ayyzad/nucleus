import type { Focus } from '@/industries/types';
import { listedWaysIn } from './invest';
import type { Model } from './model';
import type { Metric } from './types';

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

    const inputs = m.R.filter(r => p.inputTypes.includes(r.type) && family.has(r.to_id)).map(r => ({ id: r.from_id, note: '', fwd: m.isFwd(r) }));
    const allocations = m.R.filter(r => p.allocationTypes.includes(r.type) && family.has(r.to_id))
      .map(r => `Round ${r.properties.program_round}${r.to_id === u.id ? '' : ` (${m.get(r.to_id).name})`}`);
    const buyers = [
      ...rs.filter(r => r.from_id === u.id && p.buyerTypes.includes(r.type)).map(r => ({ id: r.to_id, note: r.properties.unit_count ? `${r.properties.unit_count} units` : '', fwd: m.isFwd(r) })),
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
