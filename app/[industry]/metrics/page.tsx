import type { Metadata } from 'next';
import { Head } from '@/components/blocks';
import { MetricTable } from '@/components/tables';
import { load, type PageProps } from '@/lib/page';
import { metricRows } from '@/lib/rows';

export const metadata: Metadata = { title: 'Metrics' };
export default async function Metrics({ params }: PageProps) {
  const { m } = await load(params);
  return <div className="page"><Head title="Metrics">Every number on file. Actuals, contracted figures, targets and claims are kept apart, so check the kind before you compare.</Head><MetricTable rows={m.E.flatMap(e => metricRows(m, e))} /></div>;
}
