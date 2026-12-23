import type { Metadata } from 'next';
import Link from 'next/link';
import { Fold, Reveal, Tip } from '@/components/controls';
import { Ent, Stat } from '@/components/ui';
import { BASE, compare, lines, rubric, totals, type Mark } from '@/lib/coverage';
import { ent } from '@/lib/ent';
import { fmtDate } from '@/lib/format';
import { load, type PageProps } from '@/lib/page';
import { Grid, Head, Section, Many } from '@/components/layout';
import { HeadRow, Row, Table } from '@/components/Table';

export const metadata: Metadata = { title: 'Coverage' };
const WORD: Record<Mark, string> = { on: 'On file', none: 'Searched, nothing public', todo: 'Not checked yet', na: 'Does not apply' };
const LINE: Record<Mark, string> = { on: 'Named', none: 'Not named, reason on file', todo: 'Not checked yet', na: 'Not needed' }, ORDER = ['open', 'explained', 'whole'];
const Dot = ({ mark, tip }: { mark: Mark | 'own'; tip: string }) => <Tip className={`cv cv-${mark}`} role="img" aria-label={tip} text={tip} />;
const share = (n: number) => `${n >= 10 || n === 0 ? Math.round(n) : n.toFixed(1)}%`;
const KIND = { outside: 'Published list', blind: 'Made without seeing our data', read: 'Pages we cite' };

export default async function CoveragePage({ params }: PageProps) {
  const { m, base } = await load(params), cfg = m.ind.coverage;
  const rows = rubric(m), done = rows.filter(r => r.done).length, open = rows.reduce((s, r) => s + r.todo, 0), looked = rows.filter(r => r.at).length;
  const c = compare(m), world = totals(m), chain = lines(m), count = (s: string) => chain.filter(l => l.state === s).length, lanes = m.lanes.filter(l => rows.some(r => r.step === m.lanes.indexOf(l)));
  const stepName = (id: string) => m.lanes.find(l => l.id === id)?.name ?? id;
  const lists = [...c.lists].sort((a, b) => b.list.read_at.localeCompare(a.list.read_at) || b.missing.length - a.missing.length);
  return (
    <div className="page">
      <Head title="Coverage">What we have checked, what nobody publishes, and who may still be missing.</Head>
      <Grid cols={4}>
        <Stat v={`${done} of ${rows.length}`} l="companies with nothing left to check" />
        <Stat v={looked} l="companies searched one by one" />
        <Stat v={open} l="items not checked yet" />
        <Stat v={c.lists.length ? c.missing.length : '–'} l="names on other lists that we do not have" />
      </Grid>

      {c.lists.length > 0 && <Section title={`Who is missing (${c.missing.length})`} note="Names on the lists below that are neither in the data nor left out on purpose. The more lists carry a name, the surer the gap.">
        {c.missing.length ? <Fold total={c.missing.length}><Table><thead><HeadRow><th>Name</th><th>Step</th><th>Found on</th></HeadRow></thead><tbody>{c.missing.map(x => <Row key={x.name}><td><b>{x.name}</b></td><td>{x.steps.map(stepName).join(', ')}</td><td className="wide muted">{x.lists.map((l, i) => <span key={l.id}>{i > 0 && ', '}{l.url ? <a className="link" href={l.url} target="_blank" rel="noopener noreferrer">{l.name}</a> : l.name}</span>)}</td></Row>)}</tbody></Table></Fold> : <p className="empty">None. Every name on these lists is in the data or was left out on purpose.</p>}
      </Section>}

      {c.lists.length > 0 && <Section title={`Lists we compare with (${c.lists.length})`} note="“New when read” is the number to watch. When new lists stop bringing new names, little is left to find.">
        <Fold total={lists.length}><Table><thead><HeadRow><th>List</th><th>Step</th><th>Read</th><th>Names</th><th>In our data</th><th>Left out</th><th>Missing</th><th>New when read</th></HeadRow></thead><tbody>{lists.map(({ list: l, have, out, missing }) => <Row key={l.id}>
          <td>{l.url ? <a className="link" href={l.url} target="_blank" rel="noopener noreferrer">{l.name}</a> : l.name}<div className="xs muted">{KIND[l.kind]}{l.publisher && `, ${l.publisher}`}{l.as_of && `, ${l.as_of}`}{!l.whole && ', read in part'}</div></td>
          <td>{stepName(l.step)}</td><td className="num nowrap" data-l="Read">{fmtDate(l.read_at)}</td><td className="num" data-l="Names">{l.names.length}</td><td className="num" data-l="In our data">{have}</td><td className="num" data-l="Left out">{out}</td><td className="num" data-l="Missing">{missing.length}</td><td className="num" data-l="New">{l.fresh}</td></Row>)}</tbody></Table></Fold>
      </Section>}

      {world.length > 0 && <Section title="Do the totals add up?" note="How much of the world total is held by companies in our data. The rest belongs to someone we are missing, or to someone the source does not name.">
        <div className="tw inset"><div className="adds">{world.map(t => <div key={`${t.total.step}${t.total.what}`}>
          <div><b>{t.total.what}</b><div className="xs muted"><a className="link" href={t.total.url} target="_blank" rel="noopener noreferrer">{t.total.year}</a>, {t.total.world.toLocaleString('en')} {t.total.unit}</div></div>
          <div className="bar" role="img" aria-label={`${share(t.pct)} in our data`}><i style={{ width: `${Math.min(100, t.pct)}%` }} /></div>
          <div className="num">{share(t.pct)}</div>
          <div className="small muted">{t.missing.length ? `Missing: ${t.missing.slice(0, 5).map(x => `${x.name} ${share(x.pct)}`).join(', ')}${t.missing.length > 5 ? ` and ${t.missing.length - 5} more` : ''}` : t.unnamed >= 1 ? `The source names nobody for ${share(t.unnamed)}` : 'Everyone the source names is in our data'}</div>
        </div>)}</div></div>
      </Section>}

      {chain.length > 0 && <Section title="Supply lines, end to end" note="Each player followed back to the mine and on to whoever runs the reactors. A line may start partway: a buyer can bring its own uranium, or a search may find nobody named. If nothing explains the break, it is a gap to fill.">
        <Grid cols={3}><Stat v={count('whole')} l="named at every step" /><Stat v={count('explained')} l="stop short, with the reason on file" /><Stat v={count('open')} l="stop short, and nobody has looked" /></Grid>
        <div className="key"><span><Dot mark="own" tip="Its own step" />Its own step</span>{(['on', 'none', 'todo', 'na'] as const).map(k => <span key={k}><Dot mark={k} tip={LINE[k]} />{LINE[k]}</span>)}</div>
        {lanes.filter(l => chain.some(r => r.step === m.lanes.indexOf(l))).map((l, n) => { const mine = chain.filter(r => r.step === m.lanes.indexOf(l)).sort((a, b) => ORDER.indexOf(a.state) - ORDER.indexOf(b.state) || m.deg(b.id) - m.deg(a.id)), open = mine.filter(r => r.state === 'open').length; return (
          <Reveal lazy key={l.id} className="rubd" open={n === 0} head={<><b>{l.name}</b> <span className="muted small">{mine.filter(r => r.state === 'whole').length} of {mine.length} named at every step{open > 0 && `, ${open} not explained`}</span></>}>
            <Table look="rub" scroll><thead><HeadRow><th>Company</th>{mine[0].links.map(x => <th key={x.step}>{x.step}</th>)}<th className="why">Where it stops</th></HeadRow></thead><tbody>{mine.map(r => <Row key={r.id}><td><Ent {...ent(m, r.id, true)} mark={false} focus={false} /></td>
              {r.links.map(x => <td key={x.step}><Dot mark={x.mark} tip={`${x.step}: ${x.mark === 'on' ? x.who.map(w => m.nodeById.get(w)!.short).join(', ') : x.mark === 'own' ? 'its own step' : LINE[x.mark].toLowerCase()}`} /></td>)}
              <td className="why small"><Many>{r.stops.map(s => <div key={s.id + s.side}><Link className="link" prefetch={false} href={`${base}/entities/${s.id}`}>{m.nodeById.get(s.id)!.short}</Link>: <span className="muted">{s.why ?? 'not checked yet'}</span></div>)}</Many></td></Row>)}</tbody></Table>
          </Reveal>); })}
      </Section>}

      <Section title="Company by company" note="A company is complete when nothing is left at “not checked yet”. Point at a mark to see where we looked.">
        <div className="key">{(['on', 'none', 'todo', 'na'] as const).map(k => <span key={k}><Dot mark={k} tip={WORD[k]} />{WORD[k]}</span>)}</div>
        {lanes.map(l => { const i = m.lanes.indexOf(l), mine = rows.filter(r => r.step === i).sort((a, b) => b.todo - a.todo || m.deg(b.id) - m.deg(a.id)), needs = cfg?.needs[l.id] ?? [], cols = [...BASE.map(b => ({ id: b.id as string, label: b.label as string, ask: b.ask as string })), ...needs.map(n => ({ id: n.id, label: n.label, ask: n.label }))]; return (
          <Reveal lazy key={l.id} className="rubd" open={i === 0} head={<><b>{l.name}</b> <span className="muted small">{mine.filter(r => r.done).length} of {mine.length} complete, {mine.reduce((s, r) => s + r.todo, 0)} items not checked</span></>}>
            <Table look="rub" scroll><thead><HeadRow><th>Company</th>{cols.map(x => <th key={x.id}><Tip text={x.ask}>{x.label}</Tip></th>)}<th>Searched</th></HeadRow></thead><tbody>{mine.map(r => <Row key={r.id}><td><Ent {...ent(m, r.id, true)} mark={false} focus={false} /></td>{cols.map(x => { const v = r.cells.find(y => y.id === x.id); return <td key={x.id}>{v && <Dot mark={v.mark} tip={`${x.label}: ${WORD[v.mark].toLowerCase()}${v.note ? `. ${v.note}` : ''}`} />}</td>; })}<td className="num nowrap xs">{r.at ? fmtDate(r.at) : <span className="none">Not yet</span>}</td></Row>)}</tbody></Table>
          </Reveal>); })}
      </Section>
      <p className="small muted">Questions the sources leave open are on <Link className="link" href={`${base}/research`}>Open questions</Link>.</p>
    </div>
  );
}
