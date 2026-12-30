'use client';
/** The long tables of the research, with filters that are kept in the address. */
import Link from 'next/link';
import { useMemo, type ReactNode } from 'react';
import { fmtDate } from '@/lib/format';
import type { Fact, Result as Outcome, Src, Verdict as Said } from '@/lib/desk/types';
import { DESK } from '@/lib/nav';
import { Pick, Search } from '../controls';
import { DataTable } from '../DataTable';
import { Bar, Many, Stack } from '../layout';
import { useFilters } from '../store';
import { Ent, type EntLite } from '../ui';
import { Cites, Result, Verdict, VERDICTS } from './bits';

const has = (q: string, ...text: (string | null | undefined)[]) => { const t = text.join(' ').toLowerCase(); return q.toLowerCase().split(/\s+/).every(w => t.includes(w)); };
const tally = (list: string[]) => [...list.reduce((m, x) => m.set(x, (m.get(x) ?? 0) + 1), new Map<string, number>())].sort((a, b) => b[1] - a[1]);
const Shown = ({ n, of, what }: { n: number; of: number; what: string }) => <span className="small muted end num">{n === of ? `${of} ${what}` : `${n} of ${of} ${what}`}</span>;

export interface ThingRow extends EntLite { type: string; group: string; about: string | null; links: number; facts: number; idea: { id: string; verdict: Said } | null; growth: number | null; assumed: number | null }
const pct = (v: number | null): ReactNode => (v === null ? <span className="none">–</span> : `${v > 0 ? '+' : ''}${Math.round(v * 100)}%`);
export function ThingsTable({ rows, start }: { rows: ThingRow[]; start: string }) {
  const { f, set } = useFilters({ q: '', type: start, idea: '' }), type = f.type === 'all' ? '' : f.type;
  const list = useMemo(() => rows.filter(r => (!type || r.type === type) && (!f.idea || (f.idea === 'any' ? r.idea : r.idea?.verdict === f.idea)) && has(f.q, r.name, r.ticker, r.about)), [rows, f.q, f.idea, type]), company = !type || type === 'company';
  return (
    <Stack>
      <Bar><Search value={f.q} set={q => set({ q })} hint="Name, ticker or word" /><Pick label="Everything" value={type} onChange={v => set({ type: v || 'all' })} options={tally(rows.map(r => r.type)).map(([t, n]) => [t, `${rows.find(r => r.type === t)!.group} (${n})`])} />
        {company && <Pick label="With or without an idea" value={f.idea} onChange={idea => set({ idea })} options={[['any', 'With an idea'], ...Object.entries(VERDICTS).map(([k, v]) => [k, v.name] as [string, string])]} />}<Shown n={list.length} of={rows.length} what="names" /></Bar>
      <DataTable rows={list} rowKey={r => r.id} sort="links" desc name="research-names" cols={[
        { key: 'name', label: 'Name', val: r => r.name, cls: 'subj', render: r => <Ent {...r} /> },
        { key: 'about', label: 'What it is', csv: r => r.about, cls: 'wide muted', render: r => r.about ?? <span className="none">–</span> },
        ...(company ? [
          { key: 'idea', label: 'Idea', val: (r: ThingRow) => r.idea?.verdict ?? null, render: (r: ThingRow) => (r.idea ? <Link href={`${DESK}/ideas/${r.idea.id}`}><Verdict v={r.idea.verdict} /></Link> : <span className="none">–</span>) },
          { key: 'growth', label: 'Sales growth expected', num: true, val: (r: ThingRow) => r.growth, render: (r: ThingRow) => pct(r.growth) },
          { key: 'assumed', label: 'Growth in the price', num: true, val: (r: ThingRow) => r.assumed, render: (r: ThingRow) => pct(r.assumed) },
        ] : []),
        { key: 'facts', label: 'Facts', num: true, val: r => r.facts, render: r => r.facts },
        { key: 'links', label: 'Links', num: true, val: r => r.links, render: r => r.links },
      ]} />
    </Stack>
  );
}

export interface FactRow { id: string; text: string; on: string; kind: Fact['kind']; field: string | null; about: string[]; src: Src[]; sum: boolean }
const KINDS: [Fact['kind'], string][] = [['fact', 'Facts'], ['event', 'Events'], ['market', 'What the market thinks']];
export function FactsTable({ rows, names }: { rows: FactRow[]; names: Record<string, EntLite> }) {
  const { f, set } = useFilters({ q: '', kind: '', field: '' });
  const list = useMemo(() => rows.filter(r => (!f.kind || r.kind === f.kind) && (!f.field || r.field === f.field) && has(f.q, r.text, ...r.about.map(id => names[id].name), ...r.src.map(s => s.quote))), [rows, names, f]);
  return (
    <Stack>
      <Bar><Search value={f.q} set={q => set({ q })} hint="Any word, name or quote" /><Pick label="Every kind" value={f.kind} onChange={kind => set({ kind })} options={KINDS} /><Pick label="Every field" value={f.field} onChange={field => set({ field })} options={tally(rows.flatMap(r => r.field ?? [])).map(([x, n]) => [x, `${x} (${n})`])} /><Shown n={list.length} of={rows.length} what="entries" /></Bar>
      <DataTable rows={list} rowKey={r => r.id} sort="on" desc name="research-evidence" size={50} detail={r => <Stack>{r.src.filter(s => s.quote).map((s, i) => <blockquote key={i} className="said">“{s.quote}”</blockquote>)}<p className="small muted">{r.sum && 'We worked this out from other figures. '}<Cites src={r.src} /></p></Stack>} cols={[
        { key: 'on', label: 'Date', val: r => r.on, cls: 'nowrap num', render: r => fmtDate(r.on) },
        { key: 'text', label: 'What it says', csv: r => r.text, cls: 'wide', render: r => r.text },
        { key: 'about', label: 'About', csv: r => r.about.map(id => names[id].name).join('; '), render: r => (r.about.length ? <Many>{r.about.map(id => <Ent key={id} {...names[id]} />)}</Many> : <span className="none">–</span>) },
        { key: 'field', label: 'Field', val: r => r.field, render: r => r.field ?? <span className="none">–</span> },
        { key: 'src', label: 'Source', csv: r => r.src.map(s => s.url).join(' '), render: r => <Cites src={r.src} max={1} /> },
      ]} />
    </Stack>
  );
}

export interface MethodRow { id: string; name: string; topic: string; use: string; result: Outcome | null; videos: number }
export function MethodsTable({ rows }: { rows: MethodRow[] }) {
  const { f, set } = useFilters({ q: '', topic: '', result: '' });
  const list = useMemo(() => rows.filter(r => (!f.topic || r.topic === f.topic) && (!f.result || r.result === f.result) && has(f.q, r.name, r.use, r.topic)), [rows, f]);
  return (
    <Stack>
      <Bar><Search value={f.q} set={q => set({ q })} hint="Name or use" /><Pick label="Every topic" value={f.topic} onChange={topic => set({ topic })} options={tally(rows.map(r => r.topic)).map(([t, n]) => [t, `${t} (${n})`])} /><Pick label="Every result" value={f.result} onChange={result => set({ result })} options={[['holds', 'Holds'], ['partly', 'Partly'], ['fails', 'Fails'], ['open', 'Open']]} /><Shown n={list.length} of={rows.length} what="methods" /></Bar>
      <DataTable rows={list} rowKey={r => r.id} name="methods" size={80} group={r => r.topic} groups={tally(rows.map(r => r.topic)).map(([t]) => t)} cols={[
        { key: 'name', label: 'Method', val: r => r.name, cls: 'subj', render: r => <Link className="head-l" href={`${DESK}/methods/${r.id}`}>{r.name}</Link> },
        { key: 'result', label: 'Our test', val: r => r.result, render: r => (r.result ? <Result v={r.result} /> : <span className="none">–</span>) },
        { key: 'use', label: 'What it is for', csv: r => r.use, cls: 'wide muted', render: r => r.use },
        { key: 'videos', label: 'Videos', num: true, val: r => r.videos, render: r => r.videos },
      ]} />
    </Stack>
  );
}
