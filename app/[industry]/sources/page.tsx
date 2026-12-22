import type { Metadata } from 'next';
import { Head } from '@/components/blocks';
import { SourceTable, type SourceRow } from '@/components/tables';
import { ent } from '@/lib/ent';
import { load, type PageProps } from '@/lib/page';

export const metadata: Metadata = { title: 'Sources' };
export default async function Sources({ params }: PageProps) {
  const { m } = await load(params);
  const uses = new Map<string, number>(), who = new Map<string, Set<string>>();
  const cite = (ids: string[], subject: string[]) => ids.forEach(id => {
    uses.set(id, (uses.get(id) ?? 0) + 1);
    if (!who.has(id)) who.set(id, new Set());
    subject.forEach(s => who.get(id)!.add(s));
  });
  m.E.forEach(e => { cite(e.sources, [e.id]); e.metrics.forEach(x => cite(x.sources, [e.id])); e.dates.forEach(x => cite(x.sources, [e.id])); });
  m.R.forEach(r => cite(r.sources, [r.from_id, r.to_id]));
  const rows: SourceRow[] = Object.entries(m.S).map(([id, s]) => ({ id, title: s.title, url: s.url, publisher: s.publisher, type: s.source_type, date: s.published_date, uses: uses.get(id) ?? 0, ents: [...(who.get(id) ?? [])].filter(x => m.get(x).entity_type !== 'stage').map(x => ent(m, x, true)) }));
  return <div className="page"><Head title="Sources">Every document behind the data, and who it says something about.</Head><SourceTable rows={rows} /><p className="muted small" style={{ marginTop: 14, maxWidth: '80ch' }}>Note from the data file: {m.kb.meta.source_note}</p></div>;
}
