import type { Metadata } from 'next';
import { Cites, factsOf, Facts, Versus } from '@/components/desk/bits';
import { Head, Many, Section, Stack } from '@/components/layout';
import { HeadRow, Row, Table } from '@/components/Table';
import { Ent } from '@/components/ui';
import { entOf } from '@/lib/desk/model';
import { desk } from '@/lib/desk/page';
import { fmtDate } from '@/lib/format';

export const metadata: Metadata = { title: 'Us and the market' };
const pct = (v?: number) => (v === undefined ? <span className="none">–</span> : `${v > 0 ? '+' : ''}${Math.round(v * 100)}%`), num = (v?: number, d = 2) => (v === undefined ? <span className="none">–</span> : v.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }));

export default async function Market() {
  const m = await desk('/market'), { outlooks, views } = m.d.market;
  const rank = { more: 0, less: 1, same: 2, cannot_tell: 3 };
  return (
    <div className="page">
      <Head title="Us and the market">What our research says next to what analysts expect and what the price already assumes. An idea is only worth something where these differ.</Head>
      <Section title="Where we differ" note={`${views.filter(v => v.price === 'more' || v.price === 'less').length} of ${views.length} comparisons differ from the price.`}>
        <Table><thead><HeadRow><th>Question</th><th>Against analysts</th><th>Against the price</th><th>Our reading</th><th>How strong</th><th>About</th></HeadRow></thead>
          <tbody>{[...views].sort((a, b) => rank[a.price] - rank[b.price] || rank[a.analysts] - rank[b.analysts]).map(v => <Row key={v.id} wide={7} detail={<Stack>{v.missing && <p><b>What we could not find.</b> {v.missing}</p>}{v.would_change && <p><b>What would change it.</b> {v.would_change}</p>}{v.facts.length > 0 && <Facts facts={factsOf(m, v.facts)} />}</Stack>}>
            <td className="subj wide">{v.title}</td><td><Versus v={v.analysts} /></td><td><Versus v={v.price} /></td><td className="wide muted">{v.ours}</td><td className="muted">{v.strength}</td><td>{v.about.length ? <Many>{v.about.map(id => <Ent key={id} {...entOf(m, id)} />)}</Many> : <span className="none">–</span>}</td></Row>)}</tbody></Table>
      </Section>
      <Section title="What analysts expect" note="Growth is for the next full year. “In the price” is the yearly growth a buyer needs for a normal return, by our own rough sum.">
        <Table><thead><HeadRow><th>Company</th><th className="r">Price</th><th className="r">Analysts’ target</th><th className="r">Price to earnings</th><th className="r">Sales growth</th><th className="r">Profit growth</th><th className="r">In the price</th><th className="r">Analysts</th><th>Date</th><th>Source</th></HeadRow></thead>
          <tbody>{[...outlooks].sort((a, b) => m.thing.get(a.thing)!.name.localeCompare(m.thing.get(b.thing)!.name)).map(o => <Row key={o.thing}><td className="subj"><Ent {...entOf(m, o.thing)} /></td><td className="r num" data-l="Price">{num(o.price)}</td><td className="r num" data-l="Target">{num(o.target)}</td><td className="r num" data-l="Price to earnings">{num(o.pe, 1)}</td><td className="r num" data-l="Sales growth">{pct(o.sales)}</td><td className="r num" data-l="Profit growth">{pct(o.eps)}</td><td className="r num" data-l="In the price">{o.needs_low !== undefined && o.needs_high !== undefined ? <>{pct(o.needs_low)} to {pct(o.needs_high)}</> : pct(o.needs_low ?? o.needs_high)}</td><td className="r num" data-l="Analysts">{num(o.analysts, 0)}</td><td className="num nowrap">{fmtDate(o.on)}</td><td><Cites src={o.src} max={1} /></td></Row>)}</tbody></Table>
      </Section>
    </div>
  );
}
