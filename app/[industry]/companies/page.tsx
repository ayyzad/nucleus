import type { Metadata } from 'next';
import { Head } from '@/components/blocks';
import { WaysToInvest, type ClosedRow, type ListedRow, type Stake } from '@/components/tables';
import { ent } from '@/lib/ent';
import { listedWaysIn, lookThrough } from '@/lib/invest';
import { load, type PageProps } from '@/lib/page';
import { laneName } from '@/lib/rows';

export const metadata: Metadata = { title: 'Ways to invest' };
export default async function Companies({ params }: PageProps) {
  const { m } = await load(params);
  const cos = m.E.filter(e => e.entity_type === 'company' && e.status.operational_status !== 'defunct');
  const common = (id: string) => { const n = m.nodeById.get(id)!; return { ent: ent(m, id), cc: n.cc, lane: laneName(m, id), op: n.op, scopes: n.scopes, focus: n.focus, deg: n.deg }; };
  const routes = new Map<string, Stake[]>();
  const closed: ClosedRow[] = cos.filter(e => !e.listing?.ticker).map(e => ({
    ...common(e.id), ownership: e.status.ownership_status,
    ways: listedWaysIn(m, e.id).map(w => {
      const how = w.how.toLowerCase();
      if (w.how !== 'Owns') routes.set(w.id, [...(routes.get(w.id) ?? []), { ent: ent(m, e.id, true), how, pct: null, detail: w.detail }]);
      return { ent: ent(m, w.id, true), how, pct: w.how === 'Owns' ? w.pct : null, detail: w.detail };
    }),
  }));
  const listed: ListedRow[] = cos.filter(e => e.listing?.ticker).map(e => {
    const holds = lookThrough(m, e.id), group = new Set([e.id, ...holds.map(h => h.id)]);
    const next = m.upcoming.find(x => group.has(x.entity)); // its own dates and those of what it owns
    return {
      ...common(e.id), exchange: e.listing!.exchange,
      owns: holds.map(h => ({ ent: ent(m, h.id, true), how: h.fwd ? 'planned' : '', pct: h.pct, detail: h.via.length ? `Through ${h.via.map(v => m.get(v).name).join(', ')}` : '' })),
      routes: routes.get(e.id) ?? [], next: next ? { d: next.start, p: next.precision, label: next.entity === e.id ? next.label : `${m.nodeById.get(next.entity)!.short}: ${next.label}` } : null,
    };
  });
  return (
    <div className="page">
      <Head title="Ways to invest">Listed companies with what a share also owns, and the listed names tied to every company that has no ticker on file. A route is a sourced link, not a recommendation.</Head>
      <WaysToInvest listed={listed} closed={closed} />
    </div>
  );
}
