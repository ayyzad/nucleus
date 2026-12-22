import type { Metadata } from 'next';
import Link from 'next/link';
import { Head, Section } from '@/components/blocks';
import { Research, type ReadPage } from '@/components/Research';
import { RunChecks, SignalList, type SignalRow } from '@/components/SignalList';
import { Badge, Ent, Srcs } from '@/components/ui';
import { ent } from '@/lib/ent';
import { fmtDate, human, relHuman } from '@/lib/format';
import { load, type PageProps } from '@/lib/page';
import { RESEARCH } from '@/lib/research/run';
import { CHECKS } from '@/lib/updates/checks';

export const metadata: Metadata = { title: 'Updates' };
const FROM = { research: 'Research', check: 'Scheduled check', ask: 'Ask page', auto: 'Automatic research' };

export default async function Updates({ params }: PageProps) {
  const { m, ind, base } = await load(params), { inbox, log } = ind;
  const name = new Map(CHECKS.map(c => [c.id, c.name])), runs = new Map(inbox.runs.map(r => [r.check, r]));
  const rows: SignalRow[] = inbox.signals.map(s => ({ ...s, ent: s.entity && m.nodeById.has(s.entity) ? ent(m, s.entity) : null, checkName: name.get(s.check) ?? s.check }));
  const last = runs.get(RESEARCH) ?? null, open = JSON.stringify(inbox.held), read: ReadPage[] = inbox.pages.filter(p => p.state !== 'skipped' && p.state !== 'waiting').sort((a, b) => b.at.localeCompare(a.at)).slice(0, 200).map(({ id, url, title, at, state, note }) => ({ id, url, title, at, state, note }));
  // only the names the held changes mention
  const names = Object.fromEntries([...m.E.map(e => [e.id, e.name]), ...m.R.map(r => [r.id, `${m.get(r.from_id).name} ${relHuman(r.type)} ${m.get(r.to_id).name}`]), ...m.kb.open_gaps.map(g => [g.id, g.topic])].filter(([id]) => open.includes(`"${id}"`)));
  return (
    <div className="page">
      <Head title="Updates" side={<RunChecks checks={CHECKS.map(c => ({ id: c.id, name: c.name }))} />}>What the automatic research found, what official registers have published about the names here, and every change made to the data.</Head>
      <Section title="Automatic research" note="Once a day it searches the web for news on the names and topics here, reads the pages worth reading and takes facts from them. A fact is added by itself only if its words are on the page, a second reading agrees, and it changes nothing already here.">
        <Research held={inbox.held} pages={read} names={names} last={last} waiting={inbox.pages.filter(p => p.state === 'waiting').length} titles={Object.fromEntries(inbox.held.map(h => { const p = inbox.pages.find(x => x.id === h.page); return [h.page, { url: p?.url ?? h.change.sources[0]?.url ?? '', title: p?.title ?? h.change.title }]; }))} />
      </Section>
      <Section title="Noticed by the checks" note="Leads, not facts. Nothing here is in the data yet. An item leaves the list when its page is cited in the data, or after six months.">
        <SignalList rows={rows} checks={CHECKS.map(c => ({ id: c.id, name: c.name }))} />
      </Section>
      <Section title={`Changes to the data (${log.changes.length})`}>
        {log.changes.length ? <div className="cells">{log.changes.map(c => {
          const es = c.touched.entities.filter(id => m.nodeById.has(id)), ls = c.touched.links.flatMap(id => m.R.find(r => r.id === id) ?? []), said = log.analyses.find(a => a.change === c.id);
          return (
            <details className="cell saved" key={c.id} id={c.id}>
              <summary><span className="num muted small">{fmtDate(c.at.slice(0, 10))}</span><b>{c.title}</b><span className="muted small">{FROM[c.origin]}, {es.length} {es.length === 1 ? 'entry' : 'entries'}, {ls.length} {ls.length === 1 ? 'link' : 'links'}, {c.touched.sources.length} new {c.touched.sources.length === 1 ? 'source' : 'sources'}</span></summary>
              <p className="muted small">{c.note}{said && <> <Link className="link" href={`${base}/ask#${said.id}`}>The answer that led to it</Link></>}</p>
              {c.fields.length > 0 && <div className="tw" style={{ marginTop: 12 }}><table><thead><tr><th>Entry</th><th>What</th><th>Was</th><th>Now</th></tr></thead><tbody>{c.fields.map((f, i) => <tr key={i}><td>{m.nodeById.has(f.entity) ? <Ent {...ent(m, f.entity)} /> : f.entity}</td><td>{human(f.field.split('.').at(-1)!)}</td><td className="wide muted">{f.from ?? '–'}</td><td className="wide">{f.to ?? '–'}</td></tr>)}</tbody></table></div>}
              {c.removed.map(r => <p key={r.id} className="small" style={{ marginTop: 12 }}>Removed: {m.nodeById.get(r.from)?.name ?? r.from} {relHuman(r.type)} {m.nodeById.get(r.to)?.name ?? r.to}. <span className="muted">{r.why}</span></p>)}
              {ls.length > 0 && <div className="tw" style={{ marginTop: 12 }}><table><thead><tr><th>Link</th><th>Detail</th><th>Sources</th></tr></thead><tbody>{ls.slice(0, 60).map(r => <tr key={r.id}><td><Ent {...ent(m, r.from_id)} /> <span className="muted">{relHuman(r.type)}</span> <Ent {...ent(m, r.to_id)} /></td><td className="muted wide">{[r.properties.role_title, r.properties.is_lead ? 'Lead' : null, r.properties.ownership_pct != null ? `${r.properties.ownership_pct}%` : null, r.properties.scope_note].filter(Boolean).join(', ')}</td><td><Srcs items={m.src(r.sources)} max={3} /></td></tr>)}</tbody></table>{ls.length > 60 && <p className="empty">And {ls.length - 60} more, all on the <Link className="link" href={`${base}/links`}>links page</Link>.</p>}</div>}
              {es.length > 0 && <div className="tags ents" style={{ marginTop: 12 }}>{es.map(id => <Ent key={id} {...ent(m, id)} />)}</div>}
              {c.answered.length > 0 && <p className="small" style={{ marginTop: 12 }}>Settled: {c.answered.map(a => a.topic).join('; ')}</p>}
            </details>);
        })}</div> : <p className="empty">No changes yet.</p>}
      </Section>
      <Section title="The checks" note="Fixed rules against public registers. No AI is involved, so the same input always gives the same result.">
        <div className="tw cards"><table><thead><tr><th>Check</th><th>What it does</th><th>Runs</th><th>Last run</th><th>Result</th></tr></thead><tbody>{CHECKS.map(c => { const r = runs.get(c.id); return <tr key={c.id}><td className="nowrap"><b style={{ fontWeight: 600 }}>{c.name}</b></td><td className="wide muted">{c.what}</td><td className="nowrap">{c.every === 1 ? 'Daily' : c.every === 7 ? 'Weekly' : `Every ${c.every} days`}</td><td className="num nowrap">{r ? fmtDate(r.at.slice(0, 10)) : <span className="none">Not yet</span>}</td><td className="wide">{!r ? <span className="none">–</span> : r.ok ? <Badge v="ok" /> : <><Badge v="failed" /> <span className="muted">{r.error}</span></>}</td></tr>; })}</tbody></table></div>
      </Section>
    </div>
  );
}
