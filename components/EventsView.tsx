'use client';
import { useMemo } from 'react';
import { daysBetween, fmtDate, human, toCSV } from '@/lib/format';
import type { EventRow } from '@/lib/types';
import { useInd } from './ctx';
import { Pick } from './DataTable';
import { Star, useFilters } from './store';
import { Ent, Icon, Srcs } from './ui';

const quarter = (d: string) => `${d.slice(0, 4)} Q${Math.ceil(Number(d.slice(5, 7)) / 3)}`;
/** When a period starts, as a heading: coarse dates keep their own bucket rather than a false month. */
const heading = (e: EventRow) => (e.precision === 'day' || e.precision === 'month' ? fmtDate(e.start, 'month') : fmtDate(e.start, e.precision));

export function EventsView({ rows, years }: { rows: EventRow[]; years: [number, number] }) {
  const { scopes, focus, lanes, asOf } = useInd();
  const { f, set, dirty, reset } = useFilters({ phase: 'ahead', q: '', scope: '', type: '', lane: '', at: '' });
  const pool = useMemo(() => rows.filter(e => {
    const s = f.q.trim().toLowerCase();
    return (!s || `${e.entityName} ${e.label} ${e.ticker ?? ''}`.toLowerCase().includes(s)) && (!f.scope || (f.scope === '@focus' ? e.focus : e.scopes.includes(f.scope))) && (!f.type || e.type === f.type) && (!f.lane || e.lane === f.lane);
  }), [rows, f.q, f.scope, f.type, f.lane]);
  const bins = useMemo(() => {
    const out: { id: string; past: number; next: number }[] = [];
    for (let y = years[0]; y <= years[1]; y++) for (let q = 1; q <= 4; q++) out.push({ id: `${y} Q${q}`, past: 0, next: 0 });
    const at = new Map(out.map(b => [b.id, b]));
    pool.forEach(e => { const b = at.get(quarter(e.phase === 'upcoming' && e.start < asOf ? asOf : e.start)); if (b) b[e.phase === 'upcoming' ? 'next' : 'past']++; });
    return out;
  }, [pool, years, asOf]);
  const max = Math.max(1, ...bins.map(b => b.past + b.next));
  const list = useMemo(() => {
    const at = (e: EventRow) => quarter(e.phase === 'upcoming' && e.start < asOf ? asOf : e.start);
    const xs = pool.filter(e => (f.at ? at(e) === f.at : f.phase === 'ahead' ? e.phase !== 'past' : f.phase === 'past' ? e.phase === 'past' : true));
    const desc = !f.at && f.phase === 'past';
    return xs.sort((a, b) => (desc ? b.start.localeCompare(a.start) : a.phase === 'overdue' && b.phase !== 'overdue' ? -1 : b.phase === 'overdue' && a.phase !== 'overdue' ? 1 : a.end.localeCompare(b.end) || a.start.localeCompare(b.start)));
  }, [pool, f.phase, f.at, asOf]);
  const groups = useMemo(() => {
    const g: { name: string; rows: EventRow[] }[] = [];
    list.forEach(e => { const n = e.phase === 'overdue' ? 'Date passed, outcome not recorded' : heading(e); if (g.at(-1)?.name === n) g.at(-1)!.rows.push(e); else g.push({ name: n, rows: [e] }); });
    return g;
  }, [list]);
  const save = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([toCSV(['Start', 'End', 'Precision', 'Entity', 'Ticker', 'Event', 'Type', 'Phase', 'Sources'], list.map(e => [e.start, e.end, e.precision, e.entityName, e.ticker, e.label, e.type, e.phase, e.sources.map(s => s.url).join(' ')]))], { type: 'text/csv;charset=utf-8' }));
    a.download = 'events.csv'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  const types = [...new Set(rows.map(e => e.type))].sort();
  return (
    <>
      <div className="filters">
        <div className="seg" role="group" aria-label="Time">{([['ahead', 'Ahead'], ['past', 'Happened'], ['all', 'Both']] as const).map(([v, l]) => <button key={v} aria-pressed={!f.at && f.phase === v} onClick={() => set({ phase: v, at: '' })}>{l}</button>)}</div>
        <input type="search" className="inp" aria-label="Search events" placeholder="Company, ticker or event" value={f.q} onChange={e => set({ q: e.target.value })} />
        <Pick label={scopes[0]?.label ?? 'Everything'} value={f.scope} onChange={scope => set({ scope })} options={[...(focus ? [['@focus', `${focus.name} only`] as [string, string]] : []), ...scopes.slice(1).map(s => [s.id, s.label] as [string, string])]} />
        <Pick label="Any type" value={f.type} onChange={type => set({ type })} options={types.map(t => [t, human(t)])} />
        <Pick label="Any step" value={f.lane} onChange={lane => set({ lane })} options={lanes.map(l => [l.id, l.name])} />
        {dirty && <button className="btn ghost" onClick={reset}>Clear filters</button>}
        <button className="btn ghost" onClick={save}><Icon name="down" />CSV ({list.length})</button>
      </div>
      <div className="cells"><div className="cell">
        <div className="cell-h"><h2>Events by quarter</h2><div className="key"><span><i style={{ width: 12, height: 10, background: 'var(--muted)' }} />Happened, or date passed</span><span><i style={{ width: 12, height: 10, background: 'repeating-linear-gradient(135deg, var(--accent) 0 1.5px, transparent 1.5px 4px)', boxShadow: 'inset 0 0 0 1px var(--accent)' }} />Ahead</span></div></div>
        <div className="hist">{bins.map(b => { const n = b.past + b.next; const tip = `${b.id}: ${b.past} happened, ${b.next} ahead`; return (
          <button key={b.id} title={tip} aria-label={tip} aria-pressed={f.at === b.id} disabled={!n} onClick={() => set({ at: f.at === b.id ? '' : b.id })}>
            {n > 0 && <span className="num xs muted" style={{ lineHeight: 1.1 }}>{n}</span>}{b.next > 0 && <i className="f" style={{ height: `${(b.next / max) * 78}%` }} />}{b.past > 0 && <i className="p" style={{ height: `${(b.past / max) * 78}%` }} />}
          </button>); })}</div>
        <div className="hist-x">{bins.map((b, i) => <span key={b.id}>{i % 4 === 0 ? b.id.slice(0, 4) : ''}</span>)}</div>
      </div></div>
      {!list.length && <p className="empty">No events match. Clear a filter to see more.</p>}
      <div>{groups.map((g, i) => (
        <section key={`${g.name}${i}`}><h2 className="period">{g.name}</h2>
          {g.rows.map(e => (
            <div className="evt" key={e.id}>
              <span className="num small" style={{ color: e.phase === 'upcoming' ? 'var(--accent)' : 'var(--muted)' }}>{fmtDate(e.start, e.precision)}{e.phase === 'upcoming' && e.precision === 'day' && <span className="faint xs"> {daysBetween(asOf, e.start)}d</span>}</span>
              <span style={{ display: 'flex', alignItems: 'center', gap: 2 }}><Ent id={e.entity} name={e.entityName} kind={e.kind} ticker={e.ticker} focus={e.focus} /><Star id={e.entity} name={e.entityName} /></span>
              <span className="txt">{e.label} <span className="tag">{human(e.type)}</span></span><Srcs items={e.sources} max={2} />
            </div>))}
        </section>))}</div>
    </>
  );
}
