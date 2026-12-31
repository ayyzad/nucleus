import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Result } from '@/components/desk/bits';
import { Top } from '@/components/explore/Library';
import { Cell, Grid, Section } from '@/components/layout';
import { Markdown } from '@/components/Markdown';
import { HeadRow, Row, Table } from '@/components/Table';
import { desk } from '@/lib/desk/page';
import { fmtDate } from '@/lib/format';

type P = { params: Promise<{ id: string }> };
export async function generateMetadata({ params }: P): Promise<Metadata> { const { id } = await params; return { title: (await desk(`/programs/${id}`)).d.programs.find(s => s.id === id)?.name }; }

export default async function One({ params }: P) {
  const { id } = await params, m = await desk(`/programs/${id}`), p = m.d.programs.find(x => x.id === id);
  if (!p) notFound();
  return (
    <div className="page">
      <Top m={m} at={`programs/${id}`} title={p.title} crumb={fmtDate(p.on)}>{p.state}</Top>
      <Section title="What held up and what did not"><Table><thead><HeadRow><th>Claim</th><th>Result</th><th>Why</th></HeadRow></thead>
        <tbody>{p.claims.map((c, i) => <Row key={i}><td className="subj wide">{c.says}</td><td><Result v={c.result} /></td><td className="wide muted">{c.why}</td></Row>)}</tbody></Table></Section>
      {p.body && <Markdown report text={p.body} />}
      {p.forecasts.length > 0 && <Section title="Forecasts" note="Written down so they can be checked."><Table><thead><HeadRow><th>What</th><th className="r">How likely</th><th>By</th></HeadRow></thead><tbody>{p.forecasts.map((f, i) => <Row key={i}><td className="subj wide">{f.what}</td><td className="r num" data-l="How likely">{f.pct}%</td><td className="num nowrap">{fmtDate(f.by)}</td></Row>)}</tbody></Table></Section>}
      {p.options && p.options.length > 0 && <Section title="Where it could go"><Grid cols={2} className="even">{p.options.map(o => <Cell key={o.name}><h3>{o.name}</h3><p className="muted">{o.what}</p></Cell>)}</Grid></Section>}
      {p.pages.length > 0 && <Section title="Pages on it"><Grid><Cell flush><ul className="rows">{p.pages.map(x => <li key={x.url}><a className="head-l" href={x.url} target="_blank" rel="noopener noreferrer">{x.title}</a></li>)}</ul></Cell></Grid></Section>}
    </div>
  );
}
