import type { Metadata } from 'next';
import { FactsTable } from '@/components/desk/tables';
import { Head } from '@/components/layout';
import { entOf } from '@/lib/desk/model';
import { desk } from '@/lib/desk/page';

export const metadata: Metadata = { title: 'Evidence' };
export default async function Evidence() {
  const m = await desk('/evidence'), about = new Set(m.d.facts.flatMap(f => f.about));
  return (
    <div className="page">
      <Head title="Evidence">Everything we wrote down with a source. Open a row for the words on the page it came from. An event has the date it happened, anything else the day we read it.</Head>
      <FactsTable rows={m.d.facts.map(f => ({ id: f.id, text: f.text, on: f.on, kind: f.kind, field: f.field ?? null, about: f.about, src: f.src, sum: !!f.sum }))} names={Object.fromEntries([...about].map(id => [id, entOf(m, id)]))} />
    </div>
  );
}
