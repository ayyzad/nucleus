import type { Metadata } from 'next';
import { Dates } from '@/components/desk/bits';
import { Cell, Grid, Head } from '@/components/layout';
import { ahead, type Dated } from '@/lib/desk/model';
import { desk } from '@/lib/desk/page';
import { fmtDate } from '@/lib/format';

export const metadata: Metadata = { title: 'Dates ahead' };

export default async function Ahead() {
  const m = await desk('/dates'), months = new Map<string, Dated[]>(), next = m.dates.filter(x => ahead(m, x)), past = m.dates.filter(x => !ahead(m, x)).reverse();
  next.forEach(x => months.set(x.on.slice(0, 7), [...(months.get(x.on.slice(0, 7)) ?? []), x]));
  return (
    <div className="page">
      <Head title="Dates ahead">What is due after {fmtDate(m.asOf)}: events we follow, the next check of each idea, and the day a decision is due. A ~ marks a date we estimated.</Head>
      {months.size ? <Grid cols={2} className="even">{[...months].map(([k, rows]) => <Cell flush key={k} title={fmtDate(k)}><Dates m={m} rows={rows} /></Cell>)}</Grid> : <p className="empty">Nothing ahead on file.</p>}
      {past.length > 0 && <Grid><Cell flush title="Already passed" note="What came of them is on the page of the idea or name."><Dates m={m} rows={past.slice(0, 20)} /></Cell></Grid>}
    </div>
  );
}
