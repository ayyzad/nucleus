import type { Metadata } from 'next';
import Link from 'next/link';
import { industries } from '@/industries';
import { Dates, IdeaCards, Pushes, StudyTable } from '@/components/desk/bits';
import { TimeChart } from '@/components/desk/TimeChart';
import { Cell, Grid, Head, Section } from '@/components/layout';
import { Stat } from '@/components/ui';
import { ahead } from '@/lib/desk/model';
import { desk } from '@/lib/desk/page';
import { fmtDate } from '@/lib/format';
import { DESK } from '@/lib/nav';
import { held } from '@/lib/page';

export const metadata: Metadata = { title: 'All research' };
const All = ({ to, children }: { to: string; children: string }) => <Link className="link small" href={`${DESK}/${to}`}>{children}</Link>;

export default async function Overview() {
  const m = await desk(), { d } = m, have = new Set((await held()).map(h => h.industry));
  const { ideas } = d.ideas, open = ideas.filter(i => i.verdict === 'candidate').sort((a, b) => (a.decide ?? '9').localeCompare(b.decide ?? '9')), watch = ideas.filter(i => i.verdict === 'watch').sort((a, b) => b.since.localeCompare(a.since));
  const needs = [...d.needs].sort((a, b) => b.score - a.score), next = m.dates.filter(x => ahead(m, x)), chart = d.numbers.charts[0], day = [...d.news.days].sort((a, b) => b.on.localeCompare(a.on)).find(x => x.top.length);
  const studies = [...d.studies].sort((a, b) => b.on.localeCompare(a.on)), tested = d.studies.length + d.methods.filter(x => x.result && x.result !== 'open').length, shown = open.length ? open : watch;
  return (
    <div className="page">
      <Head title="All research">{d.about.lead ?? 'Ideas, the evidence behind them, and what our tests say.'} This is research, not investment advice.</Head>
      <Grid cols="stats">
        <Stat v={open.length} l={open.length === 1 ? 'idea passed every check' : 'ideas passed every check'} /><Stat v={watch.length} l={watch.length === 1 ? 'idea on watch' : 'ideas on watch'} />
        <Stat v={needs.filter(n => n.way === 'pressed').length} l={`of ${needs.length} needs getting tighter`} /><Stat v={d.world.things.filter(t => t.type === 'company').length} l="companies followed" />
        <Stat v={d.facts.length} l="facts with a source" /><Stat v={tested} l="ideas and methods tested" />
      </Grid>
      {shown.length > 0 && <Section title={open.length ? 'Waiting for a decision' : 'On watch'} action={<All to="ideas">All ideas</All>}><IdeaCards ideas={shown.slice(0, 6)} /></Section>}
      <Grid cols={2} className="even">
        <Cell flush title="Needs under most pressure" action={<All to="needs">All needs</All>} note="Counted from news and events, not from prices. Tighter to the right, easing to the left.">{needs.length ? <Pushes m={m} needs={needs.slice(0, 8)} /> : <p className="empty">Nothing on file yet.</p>}</Cell>
        <Cell flush title="Next dates" action={<All to="dates">All dates</All>} note={`After ${fmtDate(m.asOf)}. A ~ marks a date we estimated.`}><Dates m={m} rows={next.slice(0, 7)} empty="Nothing ahead on file." /></Cell>
      </Grid>
      {(chart || day) && <Grid cols="3-2">
        {chart && <Cell title={chart.title} action={<All to="numbers">All numbers</All>} note={chart.note}><TimeChart chart={chart} table={false} /></Cell>}
        {day && <Cell flush title="In the news" action={<All to="news">All days</All>} note={`${d.news.topic}, ${fmtDate(day.on)}. By how many sites carried it.`}><ul className="rows">{day.top.slice(0, 5).map((s, i) => <li key={i}><a className="head-l" href={s.url} target="_blank" rel="noopener noreferrer">{s.title}</a><span className="xs muted">{s.site}{s.sites && s.sites > 1 ? `, ${s.sites} sites` : ''}</span></li>)}</ul></Cell>}
      </Grid>}
      {studies.length > 0 && <Section title="What our tests say" action={<All to="studies">All tests</All>} note="Each rule was written down before the result was known."><StudyTable rows={studies.slice(0, 6)} /></Section>}
      <Section title="Longer work">
        <Grid cols={2} className="even">
          {d.programs.map(p => <Link className="topic" key={p.id} href={`${DESK}/programs/${p.id}`}><h3>{p.name}</h3><p>{p.title}</p></Link>)}
          {industries.filter(i => have.has(i.slug)).map(i => <Link className="topic" key={i.slug} href={`/${i.slug}`}><h3>{i.sector} industry map</h3><p>{i.description}</p></Link>)}
          {d.reports.length > 0 && <Link className="topic" href={`${DESK}/reports`}><h3>Reports</h3><p>{d.reports.length} {d.reports.length === 1 ? 'page' : 'pages'} written along the way.</p></Link>}
        </Grid>
      </Section>
    </div>
  );
}
