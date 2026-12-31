import type { Metadata } from 'next';
import { TimeChart } from '@/components/desk/TimeChart';
import { Top } from '@/components/explore/Library';
import { Cell, Grid, Section } from '@/components/layout';
import { HeadRow, Row, Table } from '@/components/Table';
import { desk } from '@/lib/desk/page';
import { amount, fmtDate } from '@/lib/format';

export const metadata: Metadata = { title: 'Numbers' };
const From = ({ src }: { src: { name: string; url?: string }[] }) => <p className="xs muted">Source: {src.map((s, i) => <span key={i}>{i > 0 && ', '}{s.url ? <a className="link" href={s.url} target="_blank" rel="noopener noreferrer">{s.name}</a> : s.name}</span>)}</p>;

export default async function Figures() {
  const m = await desk('/numbers'), n = m.d.numbers, groups = [...new Set([...n.charts, ...n.tables].map(x => x.group))];
  return (
    <div className="page">
      <Top m={m} at="numbers" title="Numbers" crumb={`Updated ${fmtDate(n.on)}`}>Figures we keep up to date ourselves, from public records.</Top>
      {groups.map(g => { const charts = n.charts.filter(c => c.group === g), tables = n.tables.filter(t => t.group === g); return (
        <Section key={g} title={g}>
          {charts.length > 0 && <Grid cols={2} className="even">{charts.map(c => <Cell key={c.id} title={c.title} note={c.note}><TimeChart chart={c} /><From src={c.src} /></Cell>)}</Grid>}
          {tables.map(t => <div className="stack-y" key={t.id}><h3>{t.title}</h3>{t.note && <p className="muted">{t.note}</p>}
            <Table><thead><HeadRow>{t.cols.map(c => <th key={c.name} className={c.unit && c.unit !== 'date' ? 'r' : undefined}>{c.name}</th>)}</HeadRow></thead><tbody>{t.rows.map((r, i) => <Row key={i}>{r.map((v, k) => { const u = t.cols[k].unit; return <td key={k} data-l={u && u !== 'date' ? t.cols[k].name : undefined} className={u === 'date' ? 'num nowrap' : u ? 'r num' : k ? 'wide muted' : 'subj'}>{v === null ? <span className="none">–</span> : u === 'date' ? fmtDate(String(v)) : typeof v === 'number' ? amount(v, u) : v}</td>; })}</Row>)}</tbody></Table><From src={t.src} /></div>)}
        </Section>); })}
      {!groups.length && <p className="empty">No numbers on file yet.</p>}
    </div>
  );
}
