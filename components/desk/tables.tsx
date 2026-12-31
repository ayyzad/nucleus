'use client';
/** The table of methods, with filters that are kept in the address. */
import Link from 'next/link';
import { useMemo } from 'react';
import type { Result as Outcome } from '@/lib/desk/types';
import { DESK } from '@/lib/nav';
import { Pick, Search } from '../controls';
import { DataTable } from '../DataTable';
import { Bar, Stack } from '../layout';
import { useFilters } from '../store';
import { Result } from './bits';

const has = (q: string, ...text: string[]) => { const t = text.join(' ').toLowerCase(); return q.toLowerCase().split(/\s+/).every(w => t.includes(w)); };
const tally = (list: string[]) => [...list.reduce((m, x) => m.set(x, (m.get(x) ?? 0) + 1), new Map<string, number>())].sort((a, b) => b[1] - a[1]);

export interface MethodRow { id: string; name: string; topic: string; use: string; result: Outcome | null; videos: number }
export function MethodsTable({ rows }: { rows: MethodRow[] }) {
  const { f, set } = useFilters({ q: '', topic: '', result: '' });
  const list = useMemo(() => rows.filter(r => (!f.topic || r.topic === f.topic) && (!f.result || r.result === f.result) && has(f.q, r.name, r.use, r.topic)), [rows, f]);
  return (
    <Stack>
      <Bar><Search value={f.q} set={q => set({ q })} hint="Name or use" /><Pick label="Every topic" value={f.topic} onChange={topic => set({ topic })} options={tally(rows.map(r => r.topic)).map(([t, n]) => [t, `${t} (${n})`])} /><Pick label="Every result" value={f.result} onChange={result => set({ result })} options={[['holds', 'Holds'], ['partly', 'Partly'], ['fails', 'Fails'], ['open', 'Open']]} /><span className="small muted end num">{list.length === rows.length ? `${rows.length} methods` : `${list.length} of ${rows.length} methods`}</span></Bar>
      <DataTable rows={list} rowKey={r => r.id} name="methods" size={80} group={r => r.topic} groups={tally(rows.map(r => r.topic)).map(([t]) => t)} cols={[
        { key: 'name', label: 'Method', val: r => r.name, cls: 'subj', render: r => <Link className="head-l" href={`${DESK}/methods/${r.id}`}>{r.name}</Link> },
        { key: 'result', label: 'Our test', val: r => r.result, render: r => (r.result ? <Result v={r.result} /> : <span className="none">–</span>) },
        { key: 'use', label: 'What it is for', csv: r => r.use, cls: 'wide muted', render: r => r.use },
        { key: 'videos', label: 'Videos', num: true, val: r => r.videos, render: r => r.videos },
      ]} />
    </Stack>
  );
}
