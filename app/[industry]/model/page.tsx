import type { Metadata } from 'next';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { Head, Section } from '@/components/blocks';
import { KindMark, Stat } from '@/components/ui';
import { fmtDate, human, relHuman } from '@/lib/format';
import { KIND_LABEL } from '@/lib/kinds';
import { load, type PageProps } from '@/lib/page';
import type { Kind } from '@/lib/types';

export const metadata: Metadata = { title: 'Data model' };
type Defs = Record<string, { enum?: string[] }>;

export default async function DataModel({ params }: PageProps) {
  const { m, ind } = await load(params);
  const core = JSON.parse(await readFile(join(process.cwd(), 'schemas', ind.files.core), 'utf8')) as { title: string; $defs: Defs };
  const used = { roles: new Map<string, number>(), tags: new Map<string, number>(), types: new Map<string, number>(), units: new Map<string, number>() };
  const add = (k: keyof typeof used, v: string) => used[k].set(v, (used[k].get(v) ?? 0) + 1);
  m.E.forEach(e => { e.roles.forEach(r => add('roles', r)); e.tags.forEach(t => add('tags', t)); e.metrics.forEach(x => add('units', x.unit)); });
  m.R.forEach(r => add('types', r.type));
  const vocab = ([['roles', 'Roles', 'core_roles', human], ['types', 'Link types', 'core_relationship_types', relHuman], ['tags', 'Tags', 'core_tags', human], ['units', 'Units', 'core_units', (x: string) => x]] as const).map(([k, label, def, show]) => {
    const shared = new Set(core.$defs[def]?.enum ?? []);
    const all = [...used[k]].sort((a, b) => b[1] - a[1]);
    return { label, core: all.filter(([v]) => shared.has(v)), own: all.filter(([v]) => !shared.has(v)), show };
  });
  const kinds = new Map<Kind, Map<string, number>>();
  m.nodes.forEach(n => { const t = kinds.get(n.kind) ?? new Map(); t.set(n.type, (t.get(n.type) ?? 0) + 1); kinds.set(n.kind, t); });
  const c = m.kb.meta.counts;
  const list = (xs: [string, number][], show: (s: string) => string) => (xs.length ? <div className="tags">{xs.map(([v, n]) => <span className="tag" key={v} title={v}>{show(v)} <span className="num">{n}</span></span>)}</div> : <span className="none">None</span>);
  return (
    <div className="page">
      <Head title="Data model">One core schema that works for any industry, and a thin layer on top with this sector’s own words. To add another industry you write a new layer, not a new site.</Head>
      <div className="cells stats"><Stat v={c.entities} l="entities" /><Stat v={c.relationships} l="links" /><Stat v={c.sources} l="sources" /><Stat v={m.E.reduce((s, e) => s + e.metrics.length, 0)} l="metrics" /><Stat v={m.events.length} l="dated events" /></div>
      <section className="cells c3">
        {([['Core schema', ind.files.core, 'Entities, links, metrics, dates, sources, claims and open questions. The same for every industry.'], [`${ind.sector} layer`, ind.files.overlay, 'Adds the sector’s roles, tags, units, link types and technical specs. Everything else is inherited.'], ['Database', 'schema.sql', `The Postgres tables that hold the data, version ${m.kb.meta.schema_version}, as of ${fmtDate(m.asOf)}. The data itself is not part of the code.`]] as const).map(([t, f, d]) => (
          <div className="cell" key={f}><h2>{t}</h2><p className="muted small" style={{ margin: '6px 0 14px' }}>{d}</p><a className="btn" href={`/schemas/${f}`} download={f}>Download</a><p className="xs faint" style={{ marginTop: 10, overflowWrap: 'anywhere' }}><code>{f.endsWith('.sql') ? 'db' : 'schemas'}/{f}</code></p></div>))}
      </section>
      <Section title="Vocabulary in use" note={`Words from the core carry over to a new industry. Words from the ${ind.sector.toLowerCase()} layer are the ones a new industry would replace.`}>
        <div className="tw"><table><thead><tr><th /><th>From the core</th><th>From the {ind.sector.toLowerCase()} layer</th></tr></thead><tbody>{vocab.map(v => <tr key={v.label}><td><b style={{ fontWeight: 600 }}>{v.label}</b></td><td className="wide" style={{ maxWidth: 'none' }}>{list(v.core, v.show)}</td><td className="wide" style={{ maxWidth: 'none' }}>{list(v.own, v.show)}</td></tr>)}</tbody></table></div>
      </Section>
      <section className="cells c2">
        <div className="cell flush"><div className="cell-h"><h2>What the shapes mean</h2></div><ul className="rows">{[...kinds].filter(([k]) => k !== 'stage').map(([k, t]) => <li className="rank" key={k}><span className="ent"><KindMark kind={k} />{KIND_LABEL[k]}</span><span className="muted small">{[...t].map(([x, n]) => `${n} ${human(x).toLowerCase()}`).join(', ')}</span></li>)}</ul></div>
        <div className="cell flush"><div className="cell-h"><h2>What the line colours mean</h2></div><ul className="rows">{ind.edgeCategories.map(x => <li key={x.id}><span className="ent"><i style={{ width: 16, height: 3, background: `var(${x.color})` }} />{x.label}</span><span className="xs muted">{x.types.filter(t => used.types.has(t)).map(relHuman).join(', ')}</span></li>)}</ul></div>
      </section>
      <Section title="Add another industry">
        <div className="cells c2">
          <div className="cell"><h3>1. Create it</h3><p className="muted small" style={{ margin: '4px 0 10px' }}>Give it a name and the steps of its supply chain. This writes the sector layer, a config and starter data, and adds it to the menu.</p><pre className="code">{`npm run new-industry -- \\\n  --slug lithium --name "Lithium" \\\n  --stages "Mining,Refining,Cathode,Cells"`}</pre></div>
          <div className="cell"><h3>2. Fill it</h3><p className="muted small" style={{ margin: '4px 0 10px' }}>Ask for the first companies on the Ask page, or send changes in as files. Each one is checked against the schemas, for missing entities and for missing sources, before it is saved.</p><pre className="code">npm run apply -- change.json --industry lithium</pre></div>
          <div className="cell"><h3>3. Shape it</h3><p className="muted small" style={{ marginTop: 4 }}>In <code>industries/&lt;slug&gt;/config.ts</code>, set which roles sit at which step, the topics you care about and how each link type reads. Every page is built from that.</p></div>
          <div className="cell"><h3>4. Optional: pick a focus</h3><p className="muted small" style={{ marginTop: 4 }}>{ind.focus ? `${ind.focus.name} has its own page and is lit up across the site because of one config block.` : 'One config block gives a technology its own page and lights it up across the site.'} Copy <code>industries/nuclear/triso.ts</code> to do the same for another technology.</p></div>
        </div>
      </Section>
    </div>
  );
}
