import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Cites, Facts, factsOf, FoundMark, Stands, Things } from '@/components/desk/bits';
import { Cell, Grid, Head, Section } from '@/components/layout';
import { Ent } from '@/components/ui';
import { entOf } from '@/lib/desk/model';
import { desk } from '@/lib/desk/page';
import { fmtDate } from '@/lib/format';
import { DESK } from '@/lib/nav';

type P = { params: Promise<{ id: string }> };
export async function generateMetadata({ params }: P): Promise<Metadata> { const { id } = await params; return { title: (await desk(`/forecasts/${id}`)).d.calls.find(c => c.id === id)?.says }; }

export default async function One({ params }: P) {
  const { id } = await params, m = await desk(`/forecasts/${id}`), c = m.d.calls.find(x => x.id === id);
  if (!c) notFound();
  const names = c.would.map(w => ({ ...w, name: w.idea ? m.idea.get(w.idea)!.title : m.d.compass.beliefs.find(b => b.id === w.belief)!.says, href: w.idea ? `${DESK}/ideas/${w.idea}` : `${DESK}/principles#${w.belief}` }));
  return (
    <div className="page">
      <Head title={c.says} crumb={<><Link href={`${DESK}/forecasts`}>Others’ forecasts</Link><Ent {...entOf(m, c.who)} /><Stands c={c} /></>}>{c.why}</Head>
      <div className="notice"><b>Not our view.</b> {m.thing.get(c.who)!.name} said this on {fmtDate(c.made)}{c.src[0]?.quote ? `: “${c.src[0].quote}”` : '.'} <Cites src={c.src} /></div>
      <Grid cols={2} className="even">
        <Cell title="It came true if"><p>{c.true_if}</p><p className="muted small">By {fmtDate(c.by)}.</p></Cell><Cell title="It failed if"><p>{c.false_if}</p></Cell>
        <Cell flush title={`Speaks for it (${c.for.length})`}><Facts facts={factsOf(m, c.for)} /></Cell><Cell flush title={`Speaks against it (${c.against.length})`}><Facts facts={factsOf(m, c.against)} /></Cell>
      </Grid>
      {(c.checks.length > 0 || c.cannot) && <Section title="Claims inside it"><Grid><Cell flush><ul className="rows">{c.checks.map(x => <li key={x.fact}><p className="up"><FoundMark v={x.found} /> {x.how}</p><p><Cites src={m.fact.get(x.fact)!.src} /></p></li>)}{c.cannot?.map(x => <li key={x}><p className="up"><span className="badge">Can’t be checked</span> {x}</p></li>)}</ul></Cell></Grid></Section>}
      {(names.length > 0 || c.about.length > 0) && <Grid cols={names.length && c.about.length ? 2 : undefined}>
        {names.length > 0 && <Cell flush title="If it comes true"><ul className="rows">{names.map((w, i) => <li key={i}><p className="up"><span className={`badge b-${w.how === 'helps' ? 'pos' : 'neg'}`}>{w.how === 'helps' ? 'Helps' : 'Hurts'}</span> <Link className="link" href={w.href}>{w.name}</Link></p>{w.why && <p className="muted">{w.why}.</p>}</li>)}</ul></Cell>}
        {c.about.length > 0 && <Cell title="What it is about"><Things m={m} ids={c.about} /></Cell>}
      </Grid>}
    </div>
  );
}
