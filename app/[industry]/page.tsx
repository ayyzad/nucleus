import Link from 'next/link';
import { ChainStrip, DealList, EventList, GapList, Head } from '@/components/blocks';
import { Ent, FocusMark, Icon } from '@/components/ui';
import { ent } from '@/lib/ent';
import { capacityBars } from '@/lib/focus';
import { fmtDate, human } from '@/lib/format';
import { backers, chainRead, deals, peopleRows } from '@/lib/invest';
import { load, type PageProps } from '@/lib/page';

export default async function Overview({ params }: PageProps) {
  const { m, ind, base } = await load(params);
  const stages = chainRead(m);
  const f = ind.focus;
  const cap = f ? capacityBars(m, f)[0] : null;
  const top = m.nodes.filter(n => n.type === 'company').sort((a, b) => b.deg - a.deg).slice(0, 8);
  const money = backers(m).filter(b => b.group !== 'Government').slice(0, 7);
  const people = peopleRows(m).filter(p => p.runs || p.own.length).slice(0, 7);
  const rank = { high: 0, medium: 1, low: 2 };
  const gaps = [...m.kb.open_gaps].sort((a, b) => rank[a.priority] - rank[b.priority]);
  const listed = m.E.filter(e => e.listing?.ticker).length;
  const focusNext = m.upcoming.filter(e => e.focus);

  return (
    <div className="page">
      <Head title={ind.headline} side={<><Link className="btn" href={`${base}/companies`}>Ways to invest</Link><Link className="btn primary" href={`${base}/network`}>Open the network</Link></>}>{ind.description}</Head>

      <ChainStrip m={m} stages={stages} base={base} />

      {f && cap && (
        <section className="cells c-3-2">
          <Link className="cell" href={`${base}/${f.slug}`} style={{ padding: '24px 28px' }}>
            <div className="cell-h"><h2><FocusMark /> {f.headline}</h2><span className="link small">Open the {f.name} page</span></div>
            <div className="duel">
              <span className="v num hot" style={{ fontSize: 'clamp(40px,4.6vw,64px)' }}>{cap.running}</span><span className="v num" style={{ fontSize: 'clamp(40px,4.6vw,64px)' }}>{cap.announced}</span><span />
              <span className="l">{cap.unit} running today</span><span className="l">{cap.unit} announced</span>
              <p className="muted small" style={{ maxWidth: '44ch' }}>{cap.bars.length} plants report capacity. {m.focusCore.size} companies, plants, reactors and people sit in the {f.name} chain, and {focusNext.length} of its dates are still ahead.</p>
            </div>
          </Link>
          <div className="cell flush"><div className="cell-h"><h2>Next for {f.name}</h2></div><EventList m={m} rows={focusNext} limit={3} /></div>
        </section>
      )}

      <section className="cells c3">
        <div className="cell flush"><div className="cell-h"><h2>Coming up</h2><span className="muted small">{m.upcoming.length} dates</span></div><EventList m={m} rows={m.upcoming} limit={6} /><Link className="more" href={`${base}/events`}>All events</Link></div>
        <div className="cell flush"><div className="cell-h"><h2>Latest developments</h2><span className="muted small">to {fmtDate(m.asOf)}</span></div><EventList m={m} rows={m.past} limit={6} /><Link className="more" href={`${base}/events?phase=past`}>Everything that has happened</Link></div>
        <div className="cell flush"><div className="cell-h"><h2>Money raised and awarded</h2></div><DealList m={m} rows={deals(m)} limit={6} /><Link className="more" href={`${base}/capital`}>Investors and deals</Link></div>
      </section>

      <section className="cells c3">
        <div className="cell flush"><div className="cell-h"><h2>Most connected companies</h2><span className="muted small">links</span></div>
          <ul className="rows">{top.map(n => <li className="rank" key={n.id}><Ent {...ent(m, n.id)} /><span className="num">{n.deg}</span></li>)}</ul><Link className="more" href={`${base}/companies`}>{listed} listed companies, and routes into the rest</Link></div>
        <div className="cell flush"><div className="cell-h"><h2>Most active backers</h2><span className="muted small">companies</span></div>
          <ul className="rows">{money.map(b => <li className="rank" key={b.id}><Ent {...ent(m, b.id)} /><span className="num">{b.positions.length}</span><span className="xs muted" style={{ gridColumn: '1/-1' }}>{b.positions.map(p => m.nodeById.get(p.company)!.short).join(', ')}</span></li>)}</ul><Link className="more" href={`${base}/capital`}>All backers</Link></div>
        <div className="cell flush"><div className="cell-h"><h2>Key people</h2></div>
          <ul className="rows">{people.map(p => { const now = p.posts.filter(x => x.now); return <li key={p.id}><Ent {...ent(m, p.id)} /><span className="xs muted">{now.length ? now.slice(0, 2).map(x => [x.title, m.nodeById.get(x.org)!.short].filter(Boolean).join(', ')).join('; ') : p.own.length ? `Backs ${p.own.map(i => m.nodeById.get(i)!.short).join(', ')}` : human(m.get(p.id).roles[0])}</span></li>; })}</ul><Link className="more" href={`${base}/people`}>Everyone, and where they came from</Link></div>
      </section>

      <section className="cells c-2-1">
        <div className="cell flush"><div className="cell-h"><h2>Topics</h2><Link className="link small" href={`${base}/topics`}>All {m.topics.length}</Link></div>
          <ul className="rows" style={{ columns: '260px', columnGap: 1 }}>{m.topics.map(t => <li key={t.id} className="rank" style={{ breakInside: 'avoid' }}><Link className="ent" href={`${base}/topics/${t.id}`}><span className="nm">{t.name}</span></Link><span className="num muted">{t.core.length}</span></li>)}</ul></div>
        <div className="cell flush"><div className="cell-h"><h2>What the sources do not answer</h2></div><GapList m={m} gaps={gaps} limit={3} /><Link className="more" href={`${base}/research`}>All {gaps.length} open questions</Link></div>
      </section>
      <p className="muted xs"><Icon name="search" /> Research tool, not investment advice. Every figure comes from the sources in the data file; nothing here is scored or forecast.</p>
    </div>
  );
}
