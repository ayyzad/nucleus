import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { DealList, EventList, GapList, Head, Helpers, SeatTable, Section } from '@/components/blocks';
import { EgoGraph } from '@/components/graph/views';
import { SavedAnswers } from '@/components/Saved';
import { NoteBox, Star } from '@/components/store';
import { MetricTable } from '@/components/tables';
import { Badge, Ent, FocusMark, Srcs } from '@/components/ui';
import { ent } from '@/lib/ent';
import { fmtDate, human, money, relHuman } from '@/lib/format';
import { backers, backersOf, deals, listedWaysIn, lookThrough, partText, peopleRows, roundName, seats } from '@/lib/invest';
import { KIND_LABEL } from '@/lib/kinds';
import { LENS, lensTitle } from '@/lib/lens';
import { load, onFirstVisit, type PageProps } from '@/lib/page';
import { laneName, metricRows } from '@/lib/rows';

type P = PageProps<{ id: string }>;
export const generateStaticParams = onFirstVisit;
export async function generateMetadata({ params }: P): Promise<Metadata> {
  const { m, p } = await load(params);
  const e = m.byId.get(p.id);
  return { title: e?.name, description: e?.description ?? undefined };
}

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
  const topics = m.topics.filter(t => t.coreSet.has(e.id));
  const gaps = m.kb.open_gaps.filter(x => x.subject_ids.includes(e.id)), claims = m.kb.unverified_claims.filter(x => x.subject_ids.includes(e.id));
  const sources = [...new Set([...e.sources, ...e.metrics.flatMap(x => x.sources), ...e.dates.flatMap(x => x.sources), ...rs.flatMap(r => r.sources)])];
  const mets = metricRows(m, e);
  const loc = e.location, place = loc && [loc.city, loc.region_or_state, loc.country_code].filter(Boolean).join(', ');
  const fd = e.financing_details;
  const known = (v: string) => v !== 'unknown' && v !== 'not_applicable';
  const attrs = Object.entries(e.domain_specs?.attributes ?? {}).filter(([, v]) => v != null);

  return (
    <div className="page">
      <Head crumb={<><Link href={`${base}/entities`}>All entities</Link><span>{KIND_LABEL[n.kind]}</span></>} title={<>{e.name} {n.focus && <Link href={`${base}/${ind.focus!.slug}`} title={`Part of the ${ind.focus!.name} chain`} style={{ fontSize: '.5em', verticalAlign: 'middle' }}><FocusMark /></Link>}</>}
        side={<><Star id={e.id} name={e.name} /><Link className="btn" href={`${base}/network?focus=${e.id}`}>Explore in the network</Link></>}>{e.description}</Head>

      <div className="cells c-2-1">
        <div className="cell">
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
        </div>
        <div className="cell"><div className="cell-h"><h2>Your notes</h2></div><NoteBox id={e.id} /></div>
      </div>

      {(ways.length > 0 || holds.length > 0 || backer || team.length > 0) && (
        <section className="cells c2">
          {(ways.length > 0 || holds.length > 0) && <div className="cell flush"><div className="cell-h"><h2>{ways.length ? 'Listed companies tied to it' : n.ticker ? 'What a share also owns' : 'What it owns'}</h2></div>
            <ul className="rows">{ways.length ? ways.map(w => <li className="rank" key={w.id}><Ent {...ent(m, w.id)} /><span className="muted">{w.how}{w.pct ? ` ${+w.pct.toFixed(1)}%` : ''}</span>{w.detail && <span className="xs muted" style={{ gridColumn: '1/-1' }}>{w.detail}</span>}</li>)
              : holds.map(h => <li className="rank" key={h.id}><Ent {...ent(m, h.id)} /><span className="num">{h.pct != null ? `${+h.pct.toFixed(1)}%` : <span className="none">Stake not stated</span>}</span><span className="xs muted" style={{ gridColumn: '1/-1' }}>{human(m.get(h.id).entity_type)}{h.fwd && ', planned'}{h.via.length > 0 && `, through ${h.via.map(v => m.get(v).name).join(', ')}`}</span></li>)}</ul></div>}
          {backer && <div className="cell flush"><div className="cell-h"><h2>{backer.group === 'Individuals' ? 'Own money in' : 'Has put money into'}</h2></div><ul className="rows">{backer.positions.map(x => <li key={x.company}><div className="rank" style={{ display: 'grid' }}><Ent {...ent(m, x.company)} /><span className="muted">{x.rounds.length ? x.rounds.map((q, i) => <span key={q.id}>{i > 0 && ', '}<Link className="link nowrap" prefetch={false} href={`${base}/entities/${q.id}`}>{stage(q.id)}</Link>{q.lead && ' (lead)'}</span>) : relHuman(x.type)}</span></div>
            {x.note && <p className="xs muted">{x.note}</p>}{x.people.length > 0 && <div className="small" style={{ marginTop: 6 }}><Helpers m={m} list={x.people} /></div>}</li>)}</ul>
            {rest.length > 0 && <><div className="cell-h" style={{ padding: '16px 20px 0' }}><h2>{backer.positions.some(x => x.people.length) ? 'Also at the firm' : 'People at the firm'}</h2></div>{!backer.positions.some(x => x.people.length) && <p className="small muted" style={{ padding: '4px 20px 0' }}>No source says who worked on these deals.</p>}<ul className="rows">{rest.map(x => <li key={x.id}><Ent {...ent(m, x.id)} /><span className="xs muted">{[x.title, x.now ? null : 'no longer there'].filter(Boolean).join(', ')}</span></li>)}</ul></>}
            {backer.coInvestors.length > 0 && <p className="small muted" style={{ padding: '10px 20px 16px', borderTop: '1px solid var(--line)' }}>In alongside {backer.coInvestors.slice(0, 10).map((id, i) => <span key={id}>{i > 0 && ', '}<Link className="link" prefetch={false} href={`${base}/entities/${id}`}>{m.nodeById.get(id)!.short}</Link></span>)}{backer.coInvestors.length > 10 && ` and ${backer.coInvestors.length - 10} more`}.</p>}</div>}
          {team.length > 0 && <div className="cell flush"><div className="cell-h"><h2>Deals done for a firm</h2></div><ul className="rows">{team.map(d => <li key={d.firm + d.company}><div className="rank" style={{ display: 'grid' }}><Ent {...ent(m, d.company)} /><span className="muted">for {m.nodeById.get(d.firm)!.short}</span></div>
            <p className="xs muted">{[d.board, ...d.parts.map(x => (x.round ? `${stage(x.round)}: ${partText(x.text)}` : partText(x.text)))].filter(Boolean).join('. ')}</p></li>)}</ul></div>}
        </section>
      )}

      {inRound.length > 0 && <Section title={`Who was in it (${inRound.length})`} note="Each investor with the person who acted for it, where a source names one."><SeatTable m={m} seats={inRound} /></Section>}
      {behind.length > 0 && <Section title={`Who backs it (${behind.length})`} note="Leads first. The person is whoever a source ties to this company, not simply anyone at the firm.">
        <div className="tw cards"><table><thead><tr><th>Investor</th><th>Rounds</th><th>People on it</th></tr></thead><tbody>{behind.map(x => <tr key={x.id}><td><Ent {...ent(m, x.id)} />{x.p.note && <div className="xs muted" style={{ maxWidth: 320 }}>{x.p.note}</div>}</td>
          <td>{x.p.rounds.length ? x.p.rounds.map((q, i) => <span key={q.id}>{i > 0 && ', '}<Link className="link nowrap" prefetch={false} href={`${base}/entities/${q.id}`}>{stage(q.id)}</Link>{q.lead && ' (lead)'}</span>) : <span className="none">Round not named</span>}</td>
          <td className="wide">{x.group === 'Individuals' ? <span className="muted">Own money</span> : <Helpers m={m} list={x.p.people} />}</td></tr>)}</tbody></table></div>
      </Section>}

      {own.length > 0 && <Section title={`Connections (${rs.length})`} note={e.entity_type === 'person' ? 'Where they work is above, what they have invested in is on the right. Click any name to go there.' : 'What feeds or backs it is on the left, what it supplies or holds is on the right. Click any name to go there.'}>
        <EgoGraph id={e.id} nodes={g.nodes} edges={own} height={own.length > 14 ? 620 : own.length > 5 ? 480 : 340} />
        <div className="tw cards" style={{ marginTop: 12 }}><table><thead><tr><th>Who</th><th>Link</th><th>Status</th><th>Confidence</th><th>Detail</th><th>Sources</th></tr></thead>
          {groups.map(l => <tbody key={l.id}><tr><th colSpan={6} scope="colgroup">{lensTitle(l, e.entity_type === 'person')}</th></tr>{l.rs.map(r => { const o = r.from_id === e.id ? r.to_id : r.from_id, q = r.properties; return (
            <tr key={r.id}><td><Ent {...ent(m, o)} /></td><td className="nowrap">{r.from_id === e.id ? relHuman(r.type) : <><span className="muted">{n.short} ← </span>{relHuman(r.type)}</>}</td><td><Badge v={r.modality} /></td><td><Badge v={r.confidence} /></td>
              <td className="wide muted">{[q.role_title, q.ownership_pct != null ? `${q.ownership_pct}%` : null, q.amount_usd ? money(q.amount_usd) : null, q.unit_count ? `${q.unit_count} units` : null, q.max_volume ? `${q.min_volume && q.min_volume !== q.max_volume ? `${q.min_volume}–` : ''}${q.max_volume} ${q.volume_unit ?? ''}` : null, q.program_round ? `round ${q.program_round}` : null, fmtDate(q.start_date, q.date_precision), q.scope_note, q.status_note].filter(Boolean).join(', ')}</td><td><Srcs items={m.src(r.sources)} max={3} /></td></tr>); })}</tbody>)}
        </table></div></Section>}

      {evs.length + money$.length > 0 && <section className={`cells ${money$.length ? 'c3' : 'c2'}`}>
        <div className="cell flush"><div className="cell-h"><h2>Dates ahead</h2></div><EventList m={m} rows={ahead} empty="Nothing dated ahead." /></div>
        <div className="cell flush"><div className="cell-h"><h2>What has happened</h2></div><EventList m={m} rows={past} /></div>
        {money$.length > 0 && <div className="cell flush"><div className="cell-h"><h2>Money in</h2></div><DealList m={m} rows={money$} /></div>}
      </section>}

      {mets.length > 0 && <Section title={`Metrics (${mets.length})`}><MetricTable rows={mets} controls={false} entity={false} /></Section>}
      {(gaps.length > 0 || claims.length > 0) && <section className="cells"><div className="cell flush"><div className="cell-h"><h2>Open questions</h2></div><GapList m={m} gaps={gaps} />{claims.length > 0 && <ul className="rows">{claims.map(c => <li key={c.id}><h3>Unverified: {c.claim}</h3><p className="muted">{c.verification_action}</p></li>)}</ul>}</div></section>}
      {answers.length > 0 && <Section title={`Answers that mention it (${answers.length})`}><SavedAnswers m={m} list={answers} /></Section>}
      {changed.length > 0 && <Section title="Changes to this entry"><div className="cells"><div className="cell flush"><ul className="rows">{changed.map(c => <li key={c.id} className="ev"><span className="d num">{fmtDate(c.at.slice(0, 10))}</span><div><Link className="link" prefetch={false} href={`${base}/updates#${c.id}`}>{c.title}</Link>
        {c.fields.filter(x => x.entity === e.id && x.from != null).map((x, i) => <p key={i} className="small muted">{human(x.field.split('.').at(-1)!)} was “{x.from}”</p>)}</div></li>)}</ul></div></div></Section>}
      {sources.length > 0 && <Section title={`Sources (${sources.length})`}><ul className="small" style={{ columns: '340px', columnGap: 28 }}>{m.src(sources).map(s => <li key={s.id} style={{ breakInside: 'avoid', padding: '4px 0' }}><Srcs items={[s]} /><span className="muted">{s.title ?? s.publisher}</span></li>)}</ul></Section>}
    </div>
  );
}
