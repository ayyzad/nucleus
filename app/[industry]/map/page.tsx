import type { Metadata } from 'next';
import { Head } from '@/components/layout';
import { MapView, type Place } from '@/components/map/MapView';
import { load, type PageProps } from '@/lib/page';
import { SITES, spotOf } from '@/lib/places';

export const metadata: Metadata = { title: 'Map' };
const WHO = new Set(['company', 'investor', 'agency', 'institution', 'program', ...SITES]);

export default async function MapPage({ params }: PageProps) {
  const { m } = await load(params), topics = m.topics.filter(t => t.id !== 'whats_new');
  const places: Place[] = m.E.filter(e => WHO.has(e.entity_type)).map(e => {
    const n = m.nodeById.get(e.id)!, l = e.location;
    return { id: e.id, name: e.name, short: n.short, kind: n.kind, site: SITES.has(e.entity_type), cc: n.cc, spot: spotOf(l), city: l?.city ?? null,
      steps: [...new Set([n.lane, ...n.stages.map(s => s.id)])], topics: topics.filter(t => t.coreSet.has(e.id)).map(t => t.id) };
  });
  return (
    <div className="page">
      <Head title="Map">Who is where. Companies, investors and agencies sit in the city on file for them, usually the head office. Plants and projects sit where they are built or planned. A mark shows the city, not the street.</Head>
      <MapView places={places} topics={topics.map(t => [t.id, t.name])} />
    </div>
  );
}
