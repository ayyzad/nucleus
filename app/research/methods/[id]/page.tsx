import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Cites, Result } from '@/components/desk/bits';
import { Cell, Grid, Head, Section } from '@/components/layout';
import { desk } from '@/lib/desk/page';
import { fmtDate } from '@/lib/format';
import { DESK } from '@/lib/nav';

type P = { params: Promise<{ id: string }> };
export async function generateMetadata({ params }: P): Promise<Metadata> { const { id } = await params; return { title: (await desk(`/methods/${id}`)).d.methods.find(s => s.id === id)?.name }; }

export default async function One({ params }: P) {
  const { id } = await params, { d } = await desk(`/methods/${id}`), x = d.methods.find(s => s.id === id);
  if (!x) notFound();
  const videos = d.videos.filter(v => x.videos.includes(v.id));
  return (
    <div className="page">
      <Head title={x.name} crumb={<><Link href={`${DESK}/methods`}>Methods</Link><span>{x.topic}</span>{x.result && <Result v={x.result} />}</>}>{x.use}</Head>
      <Grid cols={2} className="even">
        {x.formulas.length > 0 && <Cell title="Formula">{x.formulas.map((f, i) => <p className="sum" key={i}>{f}</p>)}</Cell>}
        {(x.rule || x.checks?.length) && <Cell title="What our test found">{x.rule && <p>{x.rule}</p>}{x.checks && <ul className="plain">{x.checks.map((c, i) => <li key={i}>{c}</li>)}</ul>}</Cell>}
        {x.test && <Cell title="How to test it"><p>{x.test}</p></Cell>}{x.traps && <Cell title="Where it goes wrong"><p>{x.traps}</p></Cell>}
      </Grid>
      {x.code && <Section title="Code"><pre className="code">{x.code}</pre></Section>}
      {videos.length > 0 && <Section title="Videos on it"><Grid><Cell flush><ul className="rows">{videos.map(v => <li className="ev" key={v.id}><span className="d num">{fmtDate(v.on)}</span><a className="link" href={v.url} target="_blank" rel="noopener noreferrer">{v.title}</a></li>)}</ul></Cell></Grid></Section>}
      {x.further && x.further.length > 0 && <Section title="Further reading"><Grid><Cell flush><ul className="rows">{x.further.map((s, i) => <li key={i}><p>{s.quote} <Cites src={[{ url: s.url }]} /></p></li>)}</ul></Cell></Grid></Section>}
    </div>
  );
}
