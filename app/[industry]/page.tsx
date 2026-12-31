import type { Metadata } from 'next';
import { FindButton, FlowChain } from '@/components/FlowChain';
import { BuildoutPanel, LeadPanel, MoneyPanel, NewsPanel, RacePanel } from '@/components/overview';
import { buildout, flowData, lead, race } from '@/lib/flow';
import { lines } from '@/lib/coverage';
import { deals } from '@/lib/invest';
import { headlines } from '@/lib/news';
import { load, type PageProps } from '@/lib/page';
import { SITE } from '@/lib/site';
import { Head, Split } from '@/components/layout';

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { ind } = await load(params), name = ind.sector.toLowerCase();
  return {
    title: { absolute: `${SITE}: ${(ind.overview?.headline ?? ind.headline).replace(/^./, c => c.toLowerCase())}` },
    description: `See how the ${name} industry connects: companies, investors, people, deals and what is due next, with a source for every fact.`,
  };
}

export default async function Overview({ params }: PageProps) {
  const { m, ind, base } = await load(params), o = ind.overview;
  const runners = race(m), built = buildout(m), ahead = lead(m);
  const rounds = deals(m).filter(x => x.entity && x.date && x.date <= m.asOf).slice(0, 5);
  const d = flowData(m), news = headlines(m), stops = Object.fromEntries(lines(m).map(l => [l.id, l.stops.map(s => ({ name: m.nodeById.get(s.id)!.short, why: s.why }))]));
  return (
    <div className="page">
      <Head title={o?.headline ?? ind.headline} side={<FindButton />}>{o?.lead ?? ind.description}</Head>
      <FlowChain d={d} stops={stops} />
      {news.length > 1 && <NewsPanel m={m} base={base} rows={news} />}
      {rounds.length > 0 && <MoneyPanel m={m} base={base} rows={rounds} />}
      {runners.length > 1 && <RacePanel m={m} rows={runners} />}
      {(built || ahead) && <Split>{built && <BuildoutPanel m={m} b={built} />}{ahead && <LeadPanel d={ahead} />}</Split>}
      <p className="muted xs">Research tool, not investment advice. Every figure comes from the sources in the data file; nothing here is scored or forecast.</p>
    </div>
  );
}
