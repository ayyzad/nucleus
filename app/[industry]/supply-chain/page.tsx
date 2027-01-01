import type { Metadata } from 'next';
import Link from 'next/link';
import { NetworkExplorer } from '@/components/graph/NetworkExplorer';
import { Ent } from '@/components/ui';
import { ent } from '@/lib/ent';
import { fmtDate } from '@/lib/format';
import { chainRead, type StageRead } from '@/lib/invest';
import { load, type PageProps } from '@/lib/page';
import { Head, Section, Many } from '@/components/layout';
import { HeadRow, Row, Table } from '@/components/Table';

export const metadata: Metadata = { title: 'Supply chain' };
export default async function SupplyChain({ params }: PageProps) {
  const { m, ind, base } = await load(params);
  const stages = chainRead(m);
  const evs = new Map(m.events.map(e => [e.id, e])), gaps = new Map(m.kb.open_gaps.map(g => [g.id, g]));
  const list = (s: StageRead, p: (x: StageRead['members'][number]) => boolean, fwd: boolean) => {
    const xs = s.members.filter(p);
    return xs.length ? <Many>{xs.map(x => <Ent key={x.id} {...ent(m, x.id, true)} fwd={fwd} />)}</Many> : <span className="none">–</span>;
  };
  return (
    <div className="page">
      <Head title="Supply chain">Who works at each step, and the money, government and people around it. Click a name to trace its links, or a number to see everyone at that step.</Head>
      <NetworkExplorer nodes={m.nodes} edges={m.edges} view="chain" height={820} />
      <Section title="Step by step" note="Confirmed means the sources confirm that the company works at this step. It does not mean the output is commercial.">
        <Table look="dense">
          <thead><HeadRow><th>Step</th><th>Confirmed</th><th>Planned</th><th>Role only, no sourced link</th><th>Next dates</th><th>Open questions</th></HeadRow></thead>
          <tbody>{stages.map(s => (
            <Row key={s.id}>
              <td><h3>{ind.laneTopic?.[s.id] ? <Link className="link" href={`${base}/topics/${ind.laneTopic[s.id]}`}>{s.name}</Link> : s.name}</h3><div className="xs muted">{s.members.length} players, {s.listed} listed<br />{s.countries.join(' ')}</div></td>
              <td data-l="Confirmed">{list(s, x => x.presence === 'confirmed', false)}</td><td data-l="Planned">{list(s, x => x.presence === 'planned', true)}</td><td data-l="Role only">{list(s, x => x.presence === 'role', true)}</td>
              <td data-l="Next">{s.next.length ? <Many>{s.next.map(id => { const e = evs.get(id)!; return <span key={id} className="small"><span className="num xs muted">{fmtDate(e.start, e.precision)}</span> {e.entityName}: <span className="muted">{e.label}</span></span>; })}</Many> : <span className="none">–</span>}</td>
              <td data-l="Open">{s.gaps.length ? <Many>{s.gaps.map(id => <Link key={id} className="link" href={`${base}/research#${id}`}>{gaps.get(id)!.topic}</Link>)}</Many> : <span className="none">–</span>}</td>
            </Row>))}</tbody>
        </Table>
      </Section>
    </div>
  );
}
