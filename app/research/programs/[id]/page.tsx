import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Result } from '@/components/desk/bits';
import { Cell, Grid, Head, Section } from '@/components/layout';
import { Markdown } from '@/components/Markdown';
import { HeadRow, Row, Table } from '@/components/Table';
import { desk } from '@/lib/desk/page';
import { fmtDate } from '@/lib/format';
import { DESK } from '@/lib/nav';

type P = { params: Promise<{ id: string }> };
export async function generateMetadata({ params }: P): Promise<Metadata> { const { id } = await params; return { title: (await desk(`/programs/${id}`)).d.programs.find(s => s.id === id)?.name }; }

export default async function One({ params }: P) {
  const { id } = await params, { d } = await desk(`/programs/${id}`), p = d.programs.find(x => x.id === id);
  if (!p) notFound();
  return (
    <div className="page">
      <Head title={p.title} crumb={<><span>{p.name}</span><span className="num">{fmtDate(p.on)}</span></>}>{p.state}</Head>
      <Section title="What held up and what did not"><Table><thead><HeadRow><th>Claim</th><th>Result</th><th>Why</th><th>Test</th></HeadRow></thead>
        <tbody>{p.claims.map((c, i) => <Row key={i}><td className="subj wide">{c.says}</td><td><Result v={c.result} /></td><td className="wide muted">{c.why}</td><td>{c.study ? <Link className="link" href={`${DESK}/studies/${c.study}`}>Open</Link> : <span className="none">–</span>}</td></Row>)}</tbody></Table></Section>
      {p.body && <Markdown report text={p.body} />}
      {p.forecasts.length > 0 && <Section title="Forecasts" note="Written down so they can be checked."><Table><thead><HeadRow><th>What</th><th className="r">How likely</th><th>By</th></HeadRow></thead><tbody>{p.forecasts.map((f, i) => <Row key={i}><td className="subj wide">{f.what}</td><td className="r num" data-l="How likely">{f.pct}%</td><td className="num nowrap">{fmtDate(f.by)}</td></Row>)}</tbody></Table></Section>}
      {p.options && p.options.length > 0 && <Section title="Where it could go"><Grid cols={2} className="even">{p.options.map(o => <Cell key={o.name}><h3>{o.name}</h3><p className="muted">{o.what}</p></Cell>)}</Grid></Section>}
      {p.pages.length > 0 && <Section title="Pages on it"><Grid><Cell flush><ul className="rows">{p.pages.map(x => <li key={x.url}><a className="head-l" href={x.url} target="_blank" rel="noopener noreferrer">{x.title}</a></li>)}</ul></Cell></Grid></Section>}
    </div>
  );
}
