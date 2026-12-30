import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { Cites, Dates, Facts, IdeaCards, Stands, Versus, WAYS } from '@/components/desk/bits';
import { EgoGraph } from '@/components/graph/views';
import { Cell, Grid, Head, Section } from '@/components/layout';
import { HeadRow, Row, Table } from '@/components/Table';
import { Badge, Ent, KindMark, Stat } from '@/components/ui';
import { elsewhere } from '@/lib/desk/across';
import { entOf, tieWords, TYPE_LABEL } from '@/lib/desk/model';
import { desk } from '@/lib/desk/page';
import { fmtDate } from '@/lib/format';
import { KIND_LABEL } from '@/lib/kinds';
import { DESK } from '@/lib/nav';

type P = { params: Promise<{ id: string }> };
export async function generateMetadata({ params }: P): Promise<Metadata> { const { id } = await params; return { title: (await desk(`/entities/${id}`)).thing.get(id)?.name }; }
const price = (v: number) => v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const pct = (v: number) => `${v > 0 ? '+' : ''}${Math.round(v * 100)}%`;

export default async function One({ params }: P) {
  const { id } = await params, m = await desk(`/entities/${id}`), t = m.thing.get(id);
  if (!t && m.idea.has(id)) redirect(`${DESK}/ideas/${id}`);
  if (!t) notFound();
  const o = m.outlook.get(id), need = m.need.get(id), ideas = m.ideas.get(id) ?? [], leads = m.leads.get(id) ?? [], facts = m.facts.get(id) ?? [], ties = m.ties.get(id) ?? [], views = m.views.get(id) ?? [], dates = m.dates.filter(d => d.about.includes(id));
  const near = new Set(m.edges.filter(e => e.from === id || e.to === id).flatMap(e => [e.from, e.to])), nodes = m.nodes.filter(n => near.has(n.id)), edges = m.edges.filter(e => e.from === id || e.to === id), also = await elsewhere(t);
  const calls = m.d.calls.filter(c => c.who === id || c.about.includes(id)), asks = m.d.compass.questions.filter(q => q.about.includes(id)), shown = new Set(need?.events.map(e => e.fact));
  const parts = (['fact', 'event', 'market'] as const).map(k => ({ k, rows: facts.filter(f => f.kind === k && !shown.has(f.id)) })).filter(x => x.rows.length), names = { fact: 'Facts', event: 'Events', market: 'What the market thinks' };
  return (
    <div className="page">
      <Head title={t.name} crumb={<><Link href={`${DESK}/entities${t.type === 'company' ? '' : `?type=${t.type}`}`}>{TYPE_LABEL[t.type]}</Link><span className="line"><KindMark kind={m.node.get(id)!.kind} />{KIND_LABEL[m.node.get(id)!.kind]}</span>{t.ticker && <span className="tick">{t.ticker}</span>}</>}
        side={also.length > 0 && also.map(x => <Link className="btn" key={x.href} href={x.href}>Open in {x.name}</Link>)}>{t.about}{t.src && <> <Cites src={t.src} /></>}</Head>
      {need && <Grid cols="stats"><Stat v={WAYS[need.way][0]} l="what events are doing to it" /><Stat v={need.events.filter(e => e.way === 'presses').length} l="events that tighten it" /><Stat v={need.events.filter(e => e.way === 'eases').length} l="events that ease it" />{need.headlines !== undefined && <Stat v={need.headlines.toLocaleString('en-US')} l="headlines in a week" />}</Grid>}
      {o && <Grid cols="stats">{o.price !== undefined && <Stat v={price(o.price)} l="price" when={fmtDate(o.on)} />}{o.target !== undefined && <Stat v={price(o.target)} l="analysts’ target" when={o.analysts ? `${o.analysts} analysts` : undefined} />}{o.sales !== undefined && <Stat v={pct(o.sales)} l="sales growth expected" />}{o.eps !== undefined && <Stat v={pct(o.eps)} l="profit growth expected" when={o.eps_low !== undefined && o.eps_high !== undefined ? `${pct(o.eps_low)} to ${pct(o.eps_high)}` : undefined} />}{(o.needs_low ?? o.needs_high) !== undefined && <Stat v={[o.needs_low, o.needs_high].filter(x => x !== undefined).map(pct).join(' to ')} l="yearly growth the price assumes" when="our own rough sum" />}</Grid>}
      {ideas.length > 0 && <Section title={ideas.length === 1 ? 'Idea' : 'Ideas'}><IdeaCards ideas={ideas} /></Section>}
      {edges.length > 0 && <Section title="How it connects"><EgoGraph id={id} nodes={nodes} edges={edges} height={Math.min(620, 300 + nodes.length * 14)} /></Section>}
      {need && need.events.length > 0 && <Section title="What pushes on it"><Grid cols={2} className="even">{(['presses', 'eases'] as const).map(w => <Cell flush key={w} title={w === 'presses' ? 'Makes it tighter' : 'Brings relief'}><Facts facts={need.events.filter(e => e.way === w).map(e => m.fact.get(e.fact)!).sort((a, b) => b.on.localeCompare(a.on))} /></Cell>)}</Grid></Section>}
      {(parts.length > 0 || dates.length > 0) && <Grid cols={parts.length + (dates.length ? 1 : 0) > 1 ? 2 : undefined} className="even">{parts.map(x => <Cell flush key={x.k} title={`${names[x.k]} (${x.rows.length})`}><Facts facts={x.rows.slice(0, 40)} /></Cell>)}{dates.length > 0 && <Cell flush title="Dates"><Dates m={m} rows={dates} /></Cell>}</Grid>}
      {views.length > 0 && <Section title="Us and the market"><Table><thead><HeadRow><th>Question</th><th>Against analysts</th><th>Against the price</th><th>Our reading</th></HeadRow></thead><tbody>{views.map(v => <Row key={v.id}><td className="subj wide">{v.title}</td><td><Versus v={v.analysts} /></td><td><Versus v={v.price} /></td><td className="wide muted">{v.ours}</td></Row>)}</tbody></Table></Section>}
      {ties.length > 0 && <Section title="Links" note="A link marked low rests on a headline or a guess, not on a filing."><Table><thead><HeadRow><th>Link</th><th>To</th><th>State</th><th>Confidence</th><th>Note</th><th>Source</th></HeadRow></thead><tbody>{ties.map((x, i) => <Row key={i}><td className="nowrap">{tieWords(m, x, id)}</td><td className="subj"><Ent {...entOf(m, x.from === id ? x.to : x.from)} /></td><td><Badge v={x.state} /></td><td><Badge v={x.conf} /></td><td className="wide muted">{x.note ?? <span className="none">–</span>}</td><td>{x.src ? <Cites src={x.src} /> : <span className="none">–</span>}</td></Row>)}</tbody></Table></Section>}
      {calls.length > 0 && <Section title={t.type === 'person' ? 'What they expect' : 'What others expect'} note="Dated forecasts by other people, not our views."><Grid><Cell flush><ul className="rows">{calls.map(c => <li key={c.id}><p className="up"><Link className="link" href={`${DESK}/forecasts/${c.id}`}>{c.says}</Link> <Stands c={c} /></p><p className="muted">By {fmtDate(c.by)}. {c.why}</p></li>)}</ul></Cell></Grid></Section>}
      {leads.length > 0 && <Section title="Leads that name it"><Grid><Cell flush><ul className="rows">{leads.map(l => <li key={l.id}><Link className="head-l" href={`${DESK}/ideas#${l.id}`}>{l.title}</Link><p className="muted">{l.claim}</p></li>)}</ul></Cell></Grid></Section>}
      {asks.length > 0 && <Section title="What we do not know yet"><Grid><Cell><ul className="plain">{asks.map(q => <li key={q.id}>{q.ask}</li>)}</ul></Cell></Grid></Section>}
      {!edges.length && !facts.length && !o && !need && !calls.length && <p className="empty">Only the name is on file so far.</p>}
    </div>
  );
}
