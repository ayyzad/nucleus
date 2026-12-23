import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { DealList, EventList, GapList, Helpers, SeatTable } from '@/components/blocks';
import { EgoGraph } from '@/components/graph/views';
import { SavedAnswers } from '@/components/Saved';
import { Star } from '@/components/store';
import { MetricTable } from '@/components/tables';
import { Badge, Ent, FocusMark, Srcs } from '@/components/ui';
import { ent } from '@/lib/ent';
import { fmtDate, human, money, relHuman } from '@/lib/format';
import { backers, backersOf, deals, listedWaysIn, lookThrough, partText, peopleRows, roundName, seats } from '@/lib/invest';
import { KIND_LABEL } from '@/lib/kinds';
import { LENS, lensTitle } from '@/lib/lens';
import { newsAbout, storyKey } from '@/lib/news';
import { load, onFirstVisit, type PageProps } from '@/lib/page';
import { laneName, metricRows } from '@/lib/rows';
import { Tip } from '@/components/controls';
import { Cell, Grid, Head, Section } from '@/components/layout';
import { HeadRow, Row, Table } from '@/components/Table';

type P = PageProps<{ id: string }>;
export const generateStaticParams = onFirstVisit;
export async function generateMetadata({ params }: P): Promise<Metadata> {
  const { m, p } = await load(params);
  const e = m.byId.get(p.id);
  return { title: e?.name, description: e?.description ?? undefined };
}

/** "2018 to 2023", "since 2021", or one year. */
const years = (x: { from: string | null; to: string | null; now: boolean }) => {
  const a = x.from?.slice(0, 4), b = x.to?.slice(0, 4);
  return x.now ? (a ? `since ${a}` : 'now') : a && b && a !== b ? `${a} to ${b}` : b ?? a ?? '';
};

export default async function Profile({ params }: P) {
  const { m, ind, base, p } = await load(params);
  const e = m.byId.get(p.id);
  if (!e) notFound();
  const n = m.nodeById.get(e.id)!, rs = m.rels.get(e.id)!;
  const g = m.subgraph([e.id, ...rs.flatMap(r => [r.from_id, r.to_id])]);
  const own = g.edges.filter(x => x.from === e.id || x.to === e.id);
  const groups = LENS.map(l => ({ ...l, rs: rs.filter(r => m.lensOf(r, e.id) === l.id) })).filter(l => l.rs.length);
  const evs = m.events.filter(x => x.entity === e.id);
  const ahead = evs.filter(x => x.phase !== 'past').sort((a, b) => a.end.localeCompare(b.end)), past = evs.filter(x => x.phase === 'past').sort((a, b) => b.start.localeCompare(a.start));
  const isCo = e.entity_type === 'company';
  const holds = isCo || e.entity_type === 'investor' ? lookThrough(m, e.id) : [];
  const ways = !n.ticker && ['company', 'facility', 'project', 'product_model'].includes(e.entity_type) ? listedWaysIn(m, e.id) : [];
  const money$ = deals(m).filter(d => d.recipient === e.id || d.entity === e.id);
  const backer = backers(m).find(b => b.id === e.id);
  const rest = backer?.people.filter(x => !backer.positions.some(q => q.people.some(h => h.id === x.id))) ?? [];
  const team = e.entity_type === 'person' ? peopleRows(m).find(x => x.id === e.id)!.deals : [];
  const inRound = e.entity_type === 'financing_round' ? seats(m, e.id) : [];
  const behind = e.entity_type === 'financing_round' ? [] : backersOf(m, e.id).filter(x => x.group !== 'Government');
  const stage = (x: string) => roundName(m, x);
  const changed = ind.log.changes.filter(c => c.touched.entities.includes(e.id) || c.fields.some(x => x.entity === e.id)), answers = ind.log.analyses.filter(a => a.about.includes(e.id));
  const profile = ind.picks.profiles?.[e.id], jobs = profile?.jobs ?? [];
  const topics = m.topics.filter(t => t.coreSet.has(e.id));
  const gaps = m.kb.open_gaps.filter(x => x.subject_ids.includes(e.id)), claims = m.kb.unverified_claims.filter(x => x.subject_ids.includes(e.id));
  const sources = [...new Set([...e.sources, ...e.metrics.flatMap(x => x.sources), ...e.dates.flatMap(x => x.sources), ...rs.flatMap(r => r.sources)])];
  const mets = metricRows(m, e), news = newsAbout(m, e.id);
  const loc = e.location, place = loc && [loc.city, loc.region_or_state, loc.country_code].filter(Boolean).join(', ');
  const fd = e.financing_details;
  const known = (v: string) => v !== 'unknown' && v !== 'not_applicable';
  const attrs = Object.entries(e.domain_specs?.attributes ?? {}).filter(([, v]) => v != null);

  return (
    <div className="page">
      <Head crumb={<><Link href={`${base}/entities`}>All entities</Link><span>{KIND_LABEL[n.kind]}</span></>} title={<>{e.name} {n.focus && <Tip className="in-chain" href={`${base}/${ind.focus!.slug}`} text={`Part of the ${ind.focus!.name} chain`}><FocusMark /></Tip>}</>}
        side={<><Star id={e.id} name={e.name} /><Link className="btn" href={`${base}/network?focus=${e.id}`}>Explore in the network</Link></>}>{e.description}</Head>

      <div className={`cells${news.length ? ' c2' : ''}`}>
        <Cell>
          <dl className="kv">
            {n.ticker && <><dt>Ticker</dt><dd><span className="tick">{n.ticker}</span>{e.listing?.exchange ? `, ${e.listing.exchange}` : ''}</dd></>}
            {isCo && !n.ticker && <><dt>Ownership</dt><dd>{known(e.status.ownership_status) ? human(e.status.ownership_status) : 'Not recorded. It may be listed; no ticker is on file.'}</dd></>}
            <dt>Role</dt><dd>{e.roles.map(human).join(', ')}</dd>
            {e.entity_type !== 'person' && <><dt>Place in the chain</dt><dd>{laneName(m, e.id)}{n.stages.length > 1 && <span className="muted"> (touches {n.stages.map(s => `${m.get(s.id).name}${s.planned ? ', planned' : ''}`).join('; ')})</span>}</dd></>}
            {place && <><dt>Location</dt><dd>{place}{loc?.scope_note && <span className="muted"> {loc.scope_note}</span>}</dd></>}
            {known(e.status.operational_status) && <><dt>Status</dt><dd><Badge v={e.status.operational_status} /></dd></>}
            {known(e.status.regulatory_status) && <><dt>Regulatory</dt><dd><Badge v={e.status.regulatory_status} /></dd></>}
            {e.status.status_note && <><dt>Note</dt><dd>{e.status.status_note}</dd></>}
            {fd && <><dt>Raised by</dt><dd><Ent {...ent(m, fd.issuer_entity_id)} /></dd><dt>Amount</dt><dd className="num">{fd.amount_usd ? money(fd.amount_usd) : 'Not stated'}</dd>{fd.post_money_valuation_usd && <><dt>Valuation after</dt><dd className="num">{money(fd.post_money_valuation_usd)}</dd></>}</>}
            {attrs.map(([k, v]) => <div key={k} style={{ display: 'contents' }}><dt>{human(k)}</dt><dd>{typeof v === 'boolean' ? (v ? 'Yes' : 'No') : typeof v === 'string' ? human(v) : v}</dd></div>)}
            {topics.length > 0 && <><dt>Topics</dt><dd className="tags">{topics.map(t => <Link className="tag" key={t.id} href={`${base}/topics/${t.id}`}>{t.name}</Link>)}</dd></>}
          </dl>
        </Cell>
        {news.length > 0 && <Cell flush title="Latest news">
          <ul className="rows">{news.map(x => <li className="ev" key={x.url}><span className="d num">{fmtDate(x.date)}</span><div><Link className="link" prefetch={false} href={`${base}/news/${storyKey(x)}`}>{x.point ?? x.title}</Link></div></li>)}</ul></Cell>}
      </div>

      {profile && (jobs.length > 0 || profile.education.length > 0) && <Grid as="section" cols="2-1">
        <Cell flush title="Career" action={<a className="link small" href={profile.url} target="_blank" rel="noreferrer">LinkedIn profile</a>}>
          <ul className="rows">{jobs.map((j, i) => <li className="rank" key={i}>{j.id && m.byId.has(j.id) ? <Ent {...ent(m, j.id)} /> : <b>{j.org}</b>}<span className="num muted nowrap">{years(j)}</span>{j.title && <span className="small muted" style={{ gridColumn: '1/-1' }}>{j.title}</span>}</li>)}</ul>
          <p className="xs muted">In their own words, from a public profile{profile.read && ` read ${fmtDate(profile.read)}`}.</p></Cell>
        <Cell flush title="Education">{profile.education.length ? <ul className="rows">{profile.education.map((s, i) => <li className="rank" key={i}><b>{s.school}</b><span className="num muted nowrap">{years({ ...s, now: false })}</span>{s.degree && <span className="small muted" style={{ gridColumn: '1/-1' }}>{s.degree}</span>}</li>)}</ul> : <p className="none">Not listed.</p>}</Cell>
      </Grid>}

      {(ways.length > 0 || holds.length > 0 || backer || team.length > 0) && (
        <Grid as="section" cols={2}>
          {(ways.length > 0 || holds.length > 0) && <Cell flush title={ways.length ? 'Listed companies tied to it' : n.ticker ? 'What a share also owns' : 'What it owns'}>
            <ul className="rows">{ways.length ? ways.map(w => <li className="rank" key={w.id}><Ent {...ent(m, w.id)} /><span className="muted">{w.how}{w.pct ? ` ${+w.pct.toFixed(1)}%` : ''}</span>{w.detail && <span className="xs muted" style={{ gridColumn: '1/-1' }}>{w.detail}</span>}</li>)
              : holds.map(h => <li className="rank" key={h.id}><Ent {...ent(m, h.id)} /><span className="num">{h.pct != null ? `${+h.pct.toFixed(1)}%` : <span className="none">–</span>}</span><span className="xs muted" style={{ gridColumn: '1/-1' }}>{human(m.get(h.id).entity_type)}{h.fwd && ', planned'}{h.via.length > 0 && `, through ${h.via.map(v => m.get(v).name).join(', ')}`}</span></li>)}</ul></Cell>}
          {backer && <Cell flush title={backer.group === 'Individuals' ? 'Own money in' : 'Has put money into'}><ul className="rows">{backer.positions.map(x => <li key={x.company}><div className="rank" style={{ display: 'grid' }}><Ent {...ent(m, x.company)} /><span className="muted">{x.rounds.length ? x.rounds.map((q, i) => <span key={q.id}>{i > 0 && ', '}<Link className="link nowrap" prefetch={false} href={`${base}/entities/${q.id}`}>{stage(q.id)}</Link>{q.lead && ' (lead)'}</span>) : relHuman(x.type)}</span></div>
            {x.note && <p className="xs muted">{x.note}</p>}{x.people.length > 0 && <div className="small"><Helpers m={m} list={x.people} /></div>}</li>)}</ul>
            {rest.length > 0 && <><div className="cell-h"><h2>{backer.positions.some(x => x.people.length) ? 'Also at the firm' : 'People at the firm'}</h2></div>{!backer.positions.some(x => x.people.length) && <p className="small muted">No source says who worked on these deals.</p>}<ul className="rows">{rest.map(x => <li key={x.id}><Ent {...ent(m, x.id)} /><span className="xs muted">{[x.title, x.now ? null : 'no longer there'].filter(Boolean).join(', ')}</span></li>)}</ul></>}
            {backer.coInvestors.length > 0 && <p className="small muted foot">In alongside {backer.coInvestors.slice(0, 10).map((id, i) => <span key={id}>{i > 0 && ', '}<Link className="link" prefetch={false} href={`${base}/entities/${id}`}>{m.nodeById.get(id)!.short}</Link></span>)}{backer.coInvestors.length > 10 && ` and ${backer.coInvestors.length - 10} more`}.</p>}</Cell>}
          {team.length > 0 && <Cell flush title="Deals done for a firm"><ul className="rows">{team.map(d => <li key={d.firm + d.company}><div className="rank" style={{ display: 'grid' }}><Ent {...ent(m, d.company)} /><span className="muted">for {m.nodeById.get(d.firm)!.short}</span></div>
            <p className="xs muted">{[d.board, ...d.parts.map(x => (x.round ? `${stage(x.round)}: ${partText(x.text)}` : partText(x.text)))].filter(Boolean).join('. ')}</p></li>)}</ul></Cell>}
        </Grid>
      )}

      {inRound.length > 0 && <Section title={`Who was in it (${inRound.length})`} note="Each investor with the person who acted for it, where a source names one."><SeatTable m={m} seats={inRound} /></Section>}
      {behind.length > 0 && <Section title={`Who backs it (${behind.length})`} note="Leads first. The person is whoever a source ties to this company, not simply anyone at the firm.">
        <Table><thead><HeadRow><th>Investor</th><th>Rounds</th><th>People on it</th></HeadRow></thead><tbody>{behind.map(x => <Row key={x.id}><td><Ent {...ent(m, x.id)} />{x.p.note && <div className="xs muted">{x.p.note}</div>}</td>
          <td>{x.p.rounds.length ? x.p.rounds.map((q, i) => <span key={q.id}>{i > 0 && ', '}<Link className="link nowrap" prefetch={false} href={`${base}/entities/${q.id}`}>{stage(q.id)}</Link>{q.lead && ' (lead)'}</span>) : <span className="none">Round not named</span>}</td>
          <td className="wide">{x.group === 'Individuals' ? <span className="muted">Own money</span> : <Helpers m={m} list={x.p.people} />}</td></Row>)}</tbody></Table>
      </Section>}

      {own.length > 0 && <Section title={`Connections (${rs.length})`} note={e.entity_type === 'person' ? 'Where they work is above, what they have invested in is on the right. Click a name to see its own links.' : 'What feeds or backs it is on the left, what it supplies or holds is on the right. Click a name to see its own links.'}>
        <EgoGraph id={e.id} nodes={g.nodes} edges={own} height={own.length > 14 ? 620 : own.length > 5 ? 480 : 340} />
        <Table><thead><HeadRow><th>Who</th><th>Link</th><th>Status</th><th>Confidence</th><th>Detail</th><th>Sources</th></HeadRow></thead>
          {groups.map(l => <tbody key={l.id}><tr><th colSpan={7} scope="colgroup">{lensTitle(l, e.entity_type === 'person')}</th></tr>{l.rs.map(r => { const o = r.from_id === e.id ? r.to_id : r.from_id, q = r.properties; return (
            <Row key={r.id}><td><Ent {...ent(m, o)} /></td><td className="nowrap">{relHuman(r.type)}{r.from_id !== e.id && ' it'}</td><td><Badge v={r.modality} /></td><td><Badge v={r.confidence} /></td>
              <td className="wide muted">{[q.role_title, q.ownership_pct != null ? `${q.ownership_pct}%` : null, q.amount_usd ? money(q.amount_usd) : null, q.unit_count ? `${q.unit_count} units` : null, q.max_volume ? `${q.min_volume && q.min_volume !== q.max_volume ? `${q.min_volume}–` : ''}${q.max_volume} ${q.volume_unit ?? ''}` : null, q.program_round ? `round ${q.program_round}` : null, fmtDate(q.start_date, q.date_precision), m.scopeNote(r), q.status_note].filter(Boolean).join(', ')}</td><td><Srcs items={m.src(r.sources)} max={3} /></td></Row>); })}</tbody>)}
        </Table></Section>}

      {evs.length + money$.length > 0 && <section className={`cells ${money$.length ? 'c3' : 'c2'}`}>
        <Cell flush title="Dates ahead"><EventList m={m} rows={ahead} empty="Nothing dated ahead." /></Cell>
        <Cell flush title="What has happened"><EventList m={m} rows={past} /></Cell>
        {money$.length > 0 && <Cell flush title="Money in"><DealList m={m} rows={money$} /></Cell>}
      </section>}

      {mets.length > 0 && <Section title={`Metrics (${mets.length})`}><MetricTable rows={mets} controls={false} entity={false} /></Section>}
      {(gaps.length > 0 || claims.length > 0) && <Grid as="section"><Cell flush title="Open questions"><GapList m={m} gaps={gaps} />{claims.length > 0 && <ul className="rows">{claims.map(c => <li key={c.id}><h3>Unverified: {c.claim}</h3><p className="muted">{c.verification_action}</p></li>)}</ul>}</Cell></Grid>}
      {answers.length > 0 && <Section title={`Answers that mention it (${answers.length})`}><SavedAnswers m={m} list={answers} /></Section>}
      {changed.length > 0 && <Section title="Changes to this entry"><Grid><Cell flush><ul className="rows">{changed.map(c => <li key={c.id} className="ev"><span className="d num">{fmtDate(c.at.slice(0, 10))}</span><div><Link className="link" prefetch={false} href={`${base}/updates#${c.id}`}>{c.title}</Link>
        {c.fields.filter(x => x.entity === e.id && x.from != null).map((x, i) => <p key={i} className="small muted">{human(x.field.split('.').at(-1)!)} was “{x.from}”</p>)}</div></li>)}</ul></Cell></Grid></Section>}
      {sources.length > 0 && <Section title={`Sources (${sources.length})`}><ul className="small srcs">{m.src(sources).map(s => <li key={s.id}><Srcs items={[s]} /><span className="muted">{s.title ?? s.publisher}</span></li>)}</ul></Section>}
    </div>
  );
}
