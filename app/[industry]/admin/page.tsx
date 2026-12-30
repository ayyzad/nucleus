import type { Metadata } from 'next';
import { Research, type ReadPage } from '@/components/Research';
import { Latest } from '@/components/Latest';
import { SignOut } from '@/components/SignIn';
import { RunChecks, SignalList, type SignalRow } from '@/components/SignalList';
import { Head, Section } from '@/components/layout';
import { HeadRow, Row, Table } from '@/components/Table';
import { Badge } from '@/components/ui';
import { ent } from '@/lib/ent';
import { fmtDate, relHuman } from '@/lib/format';
import { ownerOnly } from '@/lib/owner';
import { load, type PageProps } from '@/lib/page';
import { LOOKUP, RESEARCH } from '@/lib/research/run';
import { CHECKS } from '@/lib/updates/checks';

export const metadata: Metadata = { title: 'Review', robots: { index: false } };
export const dynamic = 'force-dynamic';

export default async function Admin({ params }: PageProps) {
  await ownerOnly(`/${(await params).industry}/admin`);
  const { m, ind } = await load(params), { inbox } = ind;
  const name = new Map(CHECKS.map(c => [c.id, c.name])), runs = new Map(inbox.runs.map(r => [r.check, r]));
  const rows: SignalRow[] = inbox.signals.map(s => ({ ...s, ent: s.entity && m.nodeById.has(s.entity) ? ent(m, s.entity) : null, checkName: name.get(s.check) ?? s.check }));
  const last = runs.get(RESEARCH) ?? null, open = JSON.stringify(inbox.held), read: ReadPage[] = inbox.pages.filter(p => p.state !== 'skipped' && p.state !== 'waiting').sort((a, b) => b.at.localeCompare(a.at)).slice(0, 200).map(({ id, url, title, at, state, note }) => ({ id, url, title, at, state, note }));
  // only the names the held changes mention
  const names = Object.fromEntries([...m.E.map(e => [e.id, e.name]), ...m.R.map(r => [r.id, `${m.get(r.from_id).name} ${relHuman(r.type)} ${m.get(r.to_id).name}`]), ...m.kb.open_gaps.map(g => [g.id, g.topic])].filter(([id]) => open.includes(`"${id}"`)));
  return (
    <div className="page">
      <Head title="Review" side={<><RunChecks checks={CHECKS.map(c => ({ id: c.id, name: c.name }))} /><Latest /><SignOut /></>}>What the research added and left out, and what the checks noticed. Only you can see this page.</Head>
      <Section title="Automatic research" note="Once a day it searches the web for news on the names and topics here, reads the pages worth reading and takes facts from them. Then it looks for second sources, for missing links in the supply lines, and for what the last check below found missing. A fact is added by itself when its words are on the page and a stronger model agrees. Big news, such as a new chief executive or a funding round, also needs the company itself, a regulator or a second site to say so. The rest is left out, with the reason under “Pages read”.">
        <Research held={inbox.held} pages={read} names={names} last={last} lookup={runs.get(LOOKUP) ?? null} waiting={inbox.pages.filter(p => p.state === 'waiting').length} titles={Object.fromEntries(inbox.held.map(h => { const p = inbox.pages.find(x => x.id === h.page); return [h.page, { url: p?.url ?? h.change.sources[0]?.url ?? '', title: p?.title ?? h.change.title }]; }))} />
      </Section>
      <Section title="Noticed by the checks" note="Leads, not facts. Nothing here is in the data yet. An item leaves the list when its page is cited in the data, when the mistake it points at is fixed, when a gap has been searched for, or after six months.">
        <SignalList rows={rows} checks={CHECKS.map(c => ({ id: c.id, name: c.name }))} />
      </Section>
      <Section title="The checks" note="Most are fixed rules against public registers. The last two ask an AI model, so treat what they say as a hint.">
        <Table><thead><HeadRow><th>Check</th><th>What it does</th><th>Runs</th><th>Last run</th><th>Result</th></HeadRow></thead><tbody>{CHECKS.map(c => { const r = runs.get(c.id); return <Row key={c.id}><td className="nowrap"><b>{c.name}</b></td><td className="wide muted">{c.what}</td><td className="nowrap">{c.every === 1 ? 'Daily' : c.every === 7 ? 'Weekly' : `Every ${c.every} days`}</td><td className="num nowrap">{r ? fmtDate(r.at.slice(0, 10)) : <span className="none">Not yet</span>}</td><td className="wide">{!r ? <span className="none">–</span> : r.ok ? <><Badge v="ok" />{r.note && <> <span className="muted">{r.note}</span></>}</> : <><Badge v="failed" /> <span className="muted">{r.error}</span></>}</td></Row>; })}</tbody></Table>
      </Section>
    </div>
  );
}
