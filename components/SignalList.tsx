'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useState, useSyncExternalStore } from 'react';
import { fmtDate } from '@/lib/format';
import type { Signal } from '@/lib/updates/types';
import { useInd } from './ctx';
import { call, Gate, useSetup } from './Gate';
import { useFilters } from './store';
import { Ent, type EntLite } from './ui';

export interface SignalRow extends Signal { ent: EntLite | null; checkName: string }
const EMPTY: string[] = [];
const subs = new Set<() => void>(), cache = { raw: '', val: EMPTY };
/** Marked as read in this browser only, like the watchlist. */
function useRead(slug: string) {
  const key = `nucleus.read.${slug}`;
  const get = () => { let raw = ''; try { raw = localStorage.getItem(key) ?? ''; } catch { /* storage blocked */ } if (raw !== cache.raw) { cache.raw = raw; try { cache.val = raw ? JSON.parse(raw) : EMPTY; } catch { cache.val = EMPTY; } } return cache.val; };
  const read = useSyncExternalStore(f => { subs.add(f); return () => { subs.delete(f); }; }, get, () => EMPTY);
  const set = useCallback((ids: string[]) => { try { localStorage.setItem(key, JSON.stringify(ids.slice(-3000))); } catch { /* storage blocked */ } subs.forEach(f => f()); }, [key]);
  return { read, mark: (id: string, on: boolean) => set(on ? [...read, id] : read.filter(x => x !== id)) };
}

export function SignalList({ rows, checks }: { rows: SignalRow[]; checks: { id: string; name: string }[] }) {
  const { base, slug } = useInd(), { read, mark } = useRead(slug), { f, set } = useFilters({ check: '', show: 'new' }), [max, setMax] = useState(40);
  const list = rows.filter(r => (!f.check || r.check === f.check) && (f.show === 'all' || !read.includes(r.id)));
  return (<>
    <div className="filters">
      <select className="inp" aria-label="Check" value={f.check} onChange={e => set({ check: e.target.value })}><option value="">Every check</option>{checks.map(c => <option key={c.id} value={c.id}>{c.name} ({rows.filter(r => r.check === c.id).length})</option>)}</select>
      <div className="seg">{[['new', 'Unread'], ['all', 'All']].map(([v, l]) => <button key={v} aria-pressed={f.show === v} onClick={() => set({ show: v })}>{l}</button>)}</div>
      <span className="count" aria-live="polite">{list.length} of {rows.length}</span>
    </div>
    <div className="cells" style={{ marginTop: 10 }}><div className="cell flush">
      {list.length ? <ul className="rows signals">{list.slice(0, max).map(r => (
        <li key={r.id}><span className="d num muted xs">{fmtDate(r.date)}</span>
          <div>{r.ent && <Ent {...r.ent} />}<p>{r.url ? <a className="link" href={r.url} target="_blank" rel="noopener noreferrer">{r.title}</a> : r.title}</p>{r.detail && <p className="muted">{r.detail}</p>}</div>
          <div className="acts"><Link className="btn" href={`${base}/ask?q=${encodeURIComponent(`${r.title}.${r.url ? ` ${r.url}` : ''} What does this change for an investor, and should the data be updated?`)}`}>Ask about it</Link><button className="btn ghost" onClick={() => mark(r.id, !read.includes(r.id))}>{read.includes(r.id) ? 'Mark unread' : 'Mark read'}</button></div></li>))}</ul>
        : <p className="empty">{rows.length ? 'Nothing unread here.' : 'Nothing noticed yet. The first run fills this in.'}</p>}
      {list.length > max && <button className="more" onClick={() => setMax(max + 40)}>Show {Math.min(40, list.length - max)} more</button>}
    </div></div>
  </>);
}

export function RunChecks({ checks }: { checks: { id: string; name: string }[] }) {
  const { slug } = useInd(), router = useRouter(), gate = useSetup(), [open, setOpen] = useState(false), [busy, setBusy] = useState(false), [msg, setMsg] = useState<string | null>(null);
  const run = async () => {
    setBusy(true);
    let found = 0; const failed: string[] = [];
    for (const c of checks) {
      setMsg(`${c.name}…`);
      try { const r = await call<{ found: number; error: string | null }>('/api/checks', { industry: slug, check: c.id }); found += r.found; if (r.error) failed.push(`${c.name}: ${r.error}`); }
      catch (e) { failed.push(`${c.name}: ${(e as Error).message}`); }
    }
    setMsg(`Done. ${found} new.${failed.length ? ` Failed: ${failed.join('; ')}` : ''}`); setBusy(false); router.refresh();
  };
  if (!open) return <button className="btn" onClick={() => setOpen(true)}>Run the checks now</button>;
  return <Gate state={gate} what="Running checks" only={['A password', 'A place to save']}><div className="filters"><button className="btn primary" disabled={busy} onClick={run}>{busy ? 'Running…' : 'Run all of them'}</button>{msg && <span className="small" role="status">{msg}</span>}</div></Gate>;
}
