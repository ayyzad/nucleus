import type { Metadata } from 'next';
import { Result, StudyTable } from '@/components/desk/bits';
import { Grid, Head, Section } from '@/components/layout';
import { Stat } from '@/components/ui';
import { desk } from '@/lib/desk/page';

export const metadata: Metadata = { title: 'Tests' };

export default async function Studies() {
  const m = await desk('/studies'), all = [...m.d.studies].sort((a, b) => b.on.localeCompare(a.on)), groups = [...new Set(m.d.studies.map(s => s.group))];
  return (
    <div className="page">
      <Head title="Tests">Questions we put to past data. The rule for a pass was written down before each result was known, so a “Fails” is as useful as a “Holds”: it is something not to rely on.</Head>
      <Grid cols="stats">{(['holds', 'partly', 'fails', 'open'] as const).map(r => <Stat key={r} v={all.filter(s => s.result === r).length} l={<Result v={r} />} />)}</Grid>
      {groups.map(g => <Section key={g} title={g}><StudyTable rows={all.filter(s => s.group === g)} /></Section>)}
    </div>
  );
}
