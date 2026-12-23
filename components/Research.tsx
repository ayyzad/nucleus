'use client';
/** What the automatic research left for a person to decide, and the pages it has read. */
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { fmtDate } from '@/lib/format';
import type { CheckRun, HeldChange, Page, PageState, QuoteCheck } from '@/lib/updates/types';
import { ChangeTable } from './ChangeTable';
import { Button, Press, Reveal } from './controls';
import { useInd } from './ctx';
import { call, Gate, useSetup } from './Gate';
import { Bar, Grid } from './layout';
import { HeadRow, Row, Table } from './Table';

export type ReadPage = Pick<Page, 'id' | 'url' | 'title' | 'at' | 'state' | 'note'>;
const STATE: Record<PageState, [string, string]> = {
  saved: ['b-pos', 'Facts added'], held: ['b-acc', 'Waiting'], nothing: ['', 'Nothing new'], unreadable: ['b-warn', 'Could not be read'], failed: ['b-neg', 'Failed'],
  reading: ['b-acc', 'Being read'], waiting: ['', 'To be read'], skipped: ['', 'Passed over'],
};

export function Research({ held, pages, names, titles, last, lookup, waiting }: { held: HeldChange[]; pages: ReadPage[]; names: Record<string, string>; titles: Record<string, { url: string; title: string }>; last: CheckRun | null; lookup: CheckRun | null; waiting: number }) {
  const { slug } = useInd(), router = useRouter(), gate = useSetup(), [open, setOpen] = useState(false), [key, setKey] = useState<string | null>(null), [refreshing, refresh] = useTransition(), [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null), [gone, setGone] = useState<string[]>([]), [max, setMax] = useState(10);
  // a step is over once the page shows what came of it
  const [working, setWorking] = useState(false), busy = working || refreshing ? key : null;
  const send = async (key: string, body: object, done: (r: { summary?: string; problems?: string[] }) => string) => {
    setKey(key); setWorking(true); setMsg(null);
    try { const r = await call<{ summary?: string; problems?: string[] }>('/api/research', { industry: slug, ...body }); setMsg({ ok: !r.problems?.length, text: done(r) }); if (key !== 'run') setGone(g => [...g, key]); refresh(() => router.refresh()); }
    catch (e) { setMsg({ ok: false, text: (e as Error).message }); }
    setWorking(false);
  };
  const list = held.filter(h => !gone.includes(h.id)), locked = !gate.setup?.signedIn, mine = list.filter(h => !h.confirm), unsure = list.filter(h => h.confirm);
  const card = (h: HeldChange) => { const p = titles[h.page]; return (
    <Reveal className="cell saved" key={h.id} head={<><span className="num muted small">{fmtDate(h.at.slice(0, 10))}</span><b>{h.change.title}</b><span className="muted small">{h.why.join(' ')}</span></>}>
      <p className="muted small">{h.change.note} {p?.url && <a className="link" href={p.url} target="_blank" rel="noopener noreferrer nofollow">Open the page</a>}</p>
      <ChangeTable change={h.change} checks={Object.fromEntries(h.change.sources.flatMap(s => (s.check ? [[s.ref, s.check]] : []))) as Record<string, QuoteCheck>} name={id => names[id] ?? id} />
      <Bar><Button kind={h.confirm ? undefined : 'primary'} disabled={!!busy || locked} onClick={() => send(h.id, { action: 'save', id: h.id }, () => 'Saved. The whole site shows it now.')}>{busy === h.id ? 'Saving…' : h.confirm ? 'Save it anyway' : 'Save this'}</Button><Button disabled={!!busy || locked} onClick={() => send(h.id, { action: 'dismiss', id: h.id }, () => 'Dismissed. The page will not be read again.')}>Dismiss</Button>{locked && <span className="small muted">Sign in above to decide.</span>}</Bar>
    </Reveal>); };
  return (<>
    <Bar>
      {!open && <Button disabled={!!busy} onClick={() => setOpen(true)}>Look for news now</Button>}
      <span className="small muted">{last ? <>Last run {fmtDate(last.at.slice(0, 10))}. {last.note}</> : 'It has not run yet.'}{waiting > 0 && !last?.note?.includes('left for the next run') && ` ${waiting} ${waiting === 1 ? 'page is' : 'pages are'} waiting to be read.`}</span>
    </Bar>
    {last?.error && <p className="small err">{last.error}</p>}
    {lookup && <p className="small muted">Missing facts last looked up {fmtDate(lookup.at.slice(0, 10))}. {lookup.note}</p>}
    {lookup?.error && <p className="small err">{lookup.error}</p>}
    {(open || (list.length > 0 && locked)) && <div><Gate state={gate} what="Automatic research" only={open ? ['A password', 'A place to save', 'A Claude API key', 'A search key'] : ['A password', 'A place to save']}>
      {open && <Bar><Button kind="primary" disabled={!!busy} onClick={() => send('run', { action: 'run' }, r => [r.summary, ...(r.problems ?? [])].filter(Boolean).join(' '))}>{busy === 'run' ? 'Looking…' : 'Start'}</Button><span className="small muted">It takes up to five minutes and costs money, within the limit set for one run.</span></Bar>}
    </Gate></div>}
    {msg && <p className={`small ${msg.ok ? '' : 'err'}`} role="status" style={{ whiteSpace: 'pre-line' }}>{msg.text}</p>}

    {mine.length > 0 && <><h3 className="sub">Waiting for you ({mine.length})</h3><Grid>{mine.map(card)}</Grid></>}
    {unsure.length > 0 && <><h3 className="sub">Waiting for a second source ({unsure.length})</h3><p className="small muted">You do not have to do anything. Each one is saved once the company, a regulator or a second independent site says the same, and left out if nobody does within 30 days.</p><Grid>{unsure.map(card)}</Grid></>}

    {pages.length > 0 && <><h3 className="sub">Pages read</h3><Table><thead><HeadRow><th>Read</th><th>Page</th><th>Result</th><th>What came of it</th></HeadRow></thead><tbody>
      {pages.slice(0, max).map(p => <Row key={p.id}><td className="num nowrap">{fmtDate(p.at.slice(0, 10))}</td><td className="wide"><a className="link" href={p.url} target="_blank" rel="noopener noreferrer nofollow">{p.title}</a></td><td className="nowrap"><span className={`badge ${STATE[p.state][0]}`}>{STATE[p.state][1]}</span></td><td className="wide muted">{p.note ?? <span className="none">–</span>}</td></Row>)}
    </tbody></Table>{pages.length > max && <Press className="more" onClick={() => setMax(max + 40)}>Show {Math.min(40, pages.length - max)} more</Press>}</>}
  </>);
}
