'use client';
/** What the automatic research left for a person to decide, and the pages it has read. */
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { fmtDate } from '@/lib/format';
import type { CheckRun, HeldChange, Page, PageState, QuoteCheck } from '@/lib/updates/types';
import { ChangeTable } from './ChangeTable';
import { useInd } from './ctx';
import { call, Gate, useSetup } from './Gate';

export type ReadPage = Pick<Page, 'id' | 'url' | 'title' | 'at' | 'state' | 'note'>;
const STATE: Record<PageState, [string, string]> = {
  saved: ['b-pos', 'Facts added'], held: ['b-acc', 'Waiting for you'], nothing: ['', 'Nothing new'], unreadable: ['b-warn', 'Could not be read'], failed: ['b-neg', 'Failed'],
  reading: ['b-acc', 'Being read'], waiting: ['', 'To be read'], skipped: ['', 'Passed over'],
};

export function Research({ held, pages, names, titles, last, waiting }: { held: HeldChange[]; pages: ReadPage[]; names: Record<string, string>; titles: Record<string, { url: string; title: string }>; last: CheckRun | null; waiting: number }) {
  const { slug } = useInd(), router = useRouter(), gate = useSetup(), [open, setOpen] = useState(false), [key, setKey] = useState<string | null>(null), [refreshing, refresh] = useTransition(), [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null), [gone, setGone] = useState<string[]>([]), [max, setMax] = useState(10);
  // a step is over once the page shows what came of it
  const [working, setWorking] = useState(false), busy = working || refreshing ? key : null;
  const send = async (key: string, body: object, done: (r: { summary?: string; problems?: string[] }) => string) => {
    setKey(key); setWorking(true); setMsg(null);
    try { const r = await call<{ summary?: string; problems?: string[] }>('/api/research', { industry: slug, ...body }); setMsg({ ok: !r.problems?.length, text: done(r) }); if (key !== 'run') setGone(g => [...g, key]); refresh(() => router.refresh()); }
    catch (e) { setMsg({ ok: false, text: (e as Error).message }); }
    setWorking(false);
  };
  const list = held.filter(h => !gone.includes(h.id)), locked = !gate.setup?.signedIn;
  return (<>
    <div className="filters">
      {!open && <button className="btn" disabled={!!busy} onClick={() => setOpen(true)}>Look for news now</button>}
      <span className="small muted">{last ? <>Last run {fmtDate(last.at.slice(0, 10))}. {last.note}</> : 'It has not run yet.'}{waiting > 0 && !last?.note?.includes('left for the next run') && ` ${waiting} ${waiting === 1 ? 'page is' : 'pages are'} waiting to be read.`}</span>
    </div>
    {last?.error && <p className="small err" style={{ marginTop: 6 }}>{last.error}</p>}
    {(open || (list.length > 0 && locked)) && <div style={{ marginTop: 10 }}><Gate state={gate} what="Automatic research" only={open ? ['A password', 'A place to save', 'A Claude API key', 'A search key'] : ['A password', 'A place to save']}>
      {open && <div className="filters"><button className="btn primary" disabled={!!busy} onClick={() => send('run', { action: 'run' }, r => [r.summary, ...(r.problems ?? [])].filter(Boolean).join(' '))}>{busy === 'run' ? 'Looking…' : 'Start'}</button><span className="small muted">It takes up to five minutes and costs money, within the limit set for one run.</span></div>}
    </Gate></div>}
    {msg && <p className={`small ${msg.ok ? '' : 'err'}`} role="status" style={{ marginTop: 10, whiteSpace: 'pre-line' }}>{msg.text}</p>}

    {list.length > 0 && <><h3 className="sub">Waiting for you ({list.length})</h3><div className="cells">{list.map(h => { const p = titles[h.page]; return (
      <details className="cell saved" key={h.id}>
        <summary><span className="num muted small">{fmtDate(h.at.slice(0, 10))}</span><b>{h.change.title}</b><span className="muted small">{h.why.join(' ')}</span></summary>
        <p className="muted small" style={{ marginBottom: 12 }}>{h.change.note} {p?.url && <a className="link" href={p.url} target="_blank" rel="noopener noreferrer nofollow">Open the page</a>}</p>
        <ChangeTable change={h.change} checks={Object.fromEntries(h.change.sources.flatMap(s => (s.check ? [[s.ref, s.check]] : []))) as Record<string, QuoteCheck>} name={id => names[id] ?? id} />
        <div className="filters" style={{ marginTop: 12 }}><button className="btn primary" disabled={!!busy || locked} onClick={() => send(h.id, { action: 'save', id: h.id }, () => 'Saved. The whole site shows it now.')}>{busy === h.id ? 'Saving…' : 'Save this'}</button><button className="btn" disabled={!!busy || locked} onClick={() => send(h.id, { action: 'dismiss', id: h.id }, () => 'Dismissed. The page will not be read again.')}>Dismiss</button>{locked && <span className="small muted">Sign in above to decide.</span>}</div>
      </details>); })}</div></>}

    {pages.length > 0 && <><h3 className="sub">Pages read</h3><div className="tw cards"><table><thead><tr><th>Read</th><th>Page</th><th>Result</th><th>What came of it</th></tr></thead><tbody>
      {pages.slice(0, max).map(p => <tr key={p.id}><td className="num nowrap">{fmtDate(p.at.slice(0, 10))}</td><td className="wide"><a className="link" href={p.url} target="_blank" rel="noopener noreferrer nofollow">{p.title}</a></td><td className="nowrap"><span className={`badge ${STATE[p.state][0]}`}>{STATE[p.state][1]}</span></td><td className="wide muted">{p.note ?? <span className="none">–</span>}</td></tr>)}
    </tbody></table></div>{pages.length > max && <button className="more" onClick={() => setMax(max + 40)}>Show {Math.min(40, pages.length - max)} more</button>}</>}
  </>);
}
