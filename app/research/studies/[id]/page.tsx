import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Result } from '@/components/desk/bits';
import { Grid, Head } from '@/components/layout';
import { Markdown } from '@/components/Markdown';
import { Stat } from '@/components/ui';
import { desk } from '@/lib/desk/page';
import { fmtDate } from '@/lib/format';
import { DESK } from '@/lib/nav';

type P = { params: Promise<{ id: string }> };
export async function generateMetadata({ params }: P): Promise<Metadata> { const { id } = await params; return { title: (await desk(`/studies/${id}`)).d.studies.find(s => s.id === id)?.title }; }

export default async function One({ params }: P) {
  const { id } = await params, m = await desk(`/studies/${id}`), s = m.d.studies.find(x => x.id === id);
  if (!s) notFound();
  return (
    <div className="page">
      <Head title={s.title} crumb={<><Link href={`${DESK}/studies`}>Tests</Link><Result v={s.result} /><span>{fmtDate(s.on)}</span></>} side={s.page && <a className="btn" href={s.page} target="_blank" rel="noopener noreferrer">Open the full report</a>}>{s.answer}</Head>
      {s.figures && <Grid cols="stats">{s.figures.map((f, i) => <Stat key={i} v={f.v} l={f.l} />)}</Grid>}
      <div className="notice"><b>What we asked.</b> {s.asked}</div>
      {s.body && <Markdown report text={s.body} />}
    </div>
  );
}
