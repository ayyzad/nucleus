import type { Metadata } from 'next';
import Link from 'next/link';
import { Head, Section } from '@/components/blocks';
import { NetworkExplorer } from '@/components/graph/NetworkExplorer';
import { Ent } from '@/components/ui';
import { ent } from '@/lib/ent';
import { fmtDate } from '@/lib/format';
import { chainRead, type StageRead } from '@/lib/invest';
import { load, type PageProps } from '@/lib/page';

export const metadata: Metadata = { title: 'Supply chain' };
export default async function SupplyChain({ params }: PageProps) {
  const { m, ind, base } = await load(params);
  const stages = chainRead(m);
  const evs = new Map(m.events.map(e => [e.id, e])), gaps = new Map(m.kb.open_gaps.map(g => [g.id, g]));
  const list = (s: StageRead, p: (x: StageRead['members'][number]) => boolean, fwd: boolean) => {
    const xs = s.members.filter(p);
    return xs.length ? <div className="stack">{xs.map(x => <Ent key={x.id} {...ent(m, x.id, true)} fwd={fwd} />)}</div> : <span className="none">None</span>;
  };
  return (
    <div className="page">
      <Head title="Supply chain">Every entity at the step it works in, with the money, government and people around it. Click anything to trace its links.</Head>
      <NetworkExplorer nodes={m.nodes} edges={m.edges} view="chain" height={820} />
      <Section title="Step by step" note="Confirmed means the sources confirm that the company works at this step. It does not mean the output is commercial.">
        <div className="tw"><table className="dense">
          <thead><tr><th>Step</th><th>Confirmed</th><th>Planned</th><th>Role only, no sourced link</th><th>Next dates</th><th>Open questions</th></tr></thead>
          <tbody>{stages.map(s => (
            <tr key={s.id}>
              <td className="nowrap"><h3>{ind.laneTopic?.[s.id] ? <Link className="link" href={`${base}/topics/${ind.laneTopic[s.id]}`}>{s.name}</Link> : s.name}</h3><span className="xs muted">{s.members.length} players, {s.listed} listed<br />{s.countries.join(' ')}</span></td>
              <td>{list(s, x => x.presence === 'confirmed', false)}</td><td>{list(s, x => x.presence === 'planned', true)}</td><td>{list(s, x => x.presence === 'role', true)}</td>
              <td style={{ minWidth: 200 }}>{s.next.length ? <div className="stack">{s.next.map(id => { const e = evs.get(id)!; return <span key={id} className="small"><span className="num xs" style={{ color: 'var(--accent)' }}>{fmtDate(e.start, e.precision)}</span> {e.entityName}: <span className="muted">{e.label}</span></span>; })}</div> : <span className="none">None dated</span>}</td>
              <td style={{ minWidth: 150 }}>{s.gaps.length ? <div className="stack">{s.gaps.map(id => <Link key={id} className="link" href={`${base}/research#${id}`}>{gaps.get(id)!.topic}</Link>)}</div> : <span className="none">None logged</span>}</td>
            </tr>))}</tbody>
        </table></div>
      </Section>
    </div>
  );
}
