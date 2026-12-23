'use client';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { AskState, Turn } from '@/lib/updates/ask';
import { ChangeTable } from './ChangeTable';
import { Area, Button, Form, Press, Reveal } from './controls';
import { useInd } from './ctx';
import { call, Gate, useSetup } from './Gate';
import { Markdown } from './Markdown';
import { Bar, Cell, Grid, Stack } from './layout';

type State = AskState & { saved: { turn: number; change: string | null }[] };
const VERB = { search: 'Searched', open: 'Opened', read: 'Looked in the data for', note: '', propose: '' };

export function AskView({ names, examples }: { names: Record<string, string>; examples: string[] }) {
  const { slug } = useInd(), gate = useSetup();
  const [q, setQ] = useState(''), [id, setId] = useState<string | null>(null), [s, setS] = useState<State | null>(null);
  const [error, setError] = useState<string | null>(null), [busy, setBusy] = useState(false), [nonce, poke] = useState(0);
  const box = useRef<HTMLTextAreaElement>(null);
  useEffect(() => { const p = new URLSearchParams(window.location.search); setQ(p.get('q') ?? ''); setId(p.get('s')); }, []);
  const go = useCallback((next: string | null) => { setId(next); setS(null); setError(null); window.history.replaceState(null, '', next ? `?s=${encodeURIComponent(next)}` : window.location.pathname); }, []);

  // keep asking while it works; the server answers the agent's proposals during these calls
  const ready = !!gate.setup?.signedIn && !gate.setup.missing.length;
  useEffect(() => {
    if (!id || !ready) return;
    let on = true, t: ReturnType<typeof setTimeout>, misses = 0;
    const tick = async () => {
      try {
        const next = await call<State>(`/api/ask/${encodeURIComponent(id)}?industry=${slug}`);
        if (!on) return;
        misses = 0; setS(next); setError(null);
        if (next.status === 'working') t = setTimeout(tick, 2500);
      } catch (e) {
        if (!on) return;
        const st = (e as { status?: number }).status;
        if (st === 401) return gate.reload();
        setError((e as Error).message);
        if (st !== 404 && ++misses < 5) t = setTimeout(tick, 5000 * misses);
      }
    };
    tick();
    return () => { on = false; clearTimeout(t); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, slug, ready, nonce]);

  const run = async (f: () => Promise<void>) => { setBusy(true); setError(null); try { await f(); } catch (e) { setError((e as Error).message); } setBusy(false); };
  const ask = () => run(async () => { const r = await call<{ id: string }>('/api/ask', { industry: slug, question: q }); setQ(''); go(r.id); });
  const more = () => run(async () => { await call(`/api/ask/${id}`, { industry: slug, text: q }); setQ(''); setS(x => x && { ...x, status: 'working' }); poke(n => n + 1); });
  const allow = (confirm: string, ok: boolean) => run(async () => { await call(`/api/ask/${id}`, { industry: slug, confirm, allow: ok }); poke(n => n + 1); });

  const working = !!id && (!s || s.status === 'working') && !error, over = s && ['budget', 'failed'].includes(s.status);
  return (
    <Gate state={gate} what="Ask" only={['A password', 'A place to save', 'A Claude API key', 'The analyst']}>
      <Stack>
        {s?.turns.map((t, i) => <TurnView key={i} t={t} i={i} s={s} names={names} live={working && i === s.turns.length - 1} onSaved={() => poke(n => n + 1)} />)}
        {id && !s && !error && <Grid><Cell className="muted small" aria-live="polite">Starting…</Cell></Grid>}
        {s?.asks.map(a => <Grid key={a.id}><Cell><p className="small">It wants to {a.what}</p><Bar><Button disabled={busy} onClick={() => allow(a.id, true)}>Allow</Button><Button kind="ghost" disabled={busy} onClick={() => allow(a.id, false)}>Do not allow</Button></Bar></Cell></Grid>)}
        {s?.message && <p className="notice" role="status">{s.message}</p>}
        {error && <p className="notice err" role="alert">{error}</p>}
        {!working && !over && (
          <Form className="cells" onSubmit={e => { e.preventDefault(); if (q.trim().length > 1) (id ? more : ask)(); }}>
            <Cell>
              <Area label={id ? 'Follow-up question' : 'Your question'} box={box} rows={id ? 2 : 4} maxLength={4000} value={q} set={setQ} placeholder={id ? 'Ask a follow-up' : 'Ask about a company, a deal, a person, a step in the chain or how they connect'} />
              <Bar><Button type="submit" kind="primary" disabled={busy || q.trim().length < (id ? 2 : 5)}>{id ? 'Ask follow-up' : 'Ask'}</Button>{id && <Button onClick={() => { go(null); setQ(''); }}>New question</Button>}
                {!id && <span className="muted small">It reads the data here, searches the web and answers with sources. Nothing is saved until you say so.</span>}
                {s?.costUsd != null && <span className="count">This conversation has cost ${s.costUsd.toFixed(2)}</span>}</Bar>
            </Cell>
          </Form>
        )}
        {over && <Bar><Button onClick={() => go(null)}>New question</Button>{s.costUsd != null && <span className="muted small">This conversation cost ${s.costUsd.toFixed(2)}</span>}</Bar>}
        {!id && <Grid><Cell flush title="Try one of these"><ul className="rows">{examples.map(x => <li key={x}><Press className="linkish" onClick={() => { setQ(x); box.current?.focus(); }}>{x}</Press></li>)}</ul></Cell></Grid>}
      </Stack>
    </Gate>
  );
}

function TurnView({ t, i, s, names, live, onSaved }: { t: Turn; i: number; s: State; names: Record<string, string>; live: boolean; onSaved: () => void }) {
  const { slug } = useInd(), router = useRouter();
  const [busy, setBusy] = useState(false), [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const saved = s.saved?.find(x => x.turn === i), p = t.proposal, name = (id: string) => names[id] ?? id;
  const unread = p ? Object.values(p.checks).filter(c => c === 'unread').length : 0;
  const store = async (withChanges: boolean) => {
    setBusy(true); setMsg(null);
    try {
      await call(`/api/ask/${s.id}/apply`, { industry: slug, turn: i, proposal: withChanges ? p!.id : null });
      setMsg({ ok: true, text: withChanges ? 'Saved. The whole site shows the changes now.' : 'Saved. It is in the list below.' }); onSaved(); router.refresh();
    } catch (e) { setMsg({ ok: false, text: (e as Error).message }); }
    setBusy(false);
  };
  return (
    <Grid as="article" className="turn">
      <Cell><h2>{t.question}</h2></Cell>
      {(live || t.steps.length > 0) && <Cell><Reveal key={String(live)} open={live} head={<span className="small muted" aria-live="polite">{live ? 'Working on it. This usually takes a few minutes, and you can leave and come back to this address.' : `How it got there (${t.steps.length} steps)`}</span>}>
        <ol className="steps">{t.steps.map(x => <li key={x.id} className={x.kind}>{VERB[x.kind] && <span className="muted">{VERB[x.kind]} </span>}{x.url ? <a className="link" href={x.url} target="_blank" rel="noopener noreferrer nofollow">{x.text}</a> : x.kind === 'note' ? <Markdown text={x.text} /> : x.text}</li>)}</ol></Reveal></Cell>}
      {t.answer && <Cell><Markdown text={t.answer} /></Cell>}
      {!live && p && <Cell flush title="Proposed changes to the data"><p className="muted small">{p.change.note}{unread > 0 && ` ${unread} ${unread === 1 ? 'page' : 'pages'} could not be read by a program, so check ${unread === 1 ? 'that quote' : 'those quotes'} yourself.`}</p><ChangeTable change={p.change} checks={p.checks} name={name} /></Cell>}
      {!live && (t.answer || p) && s.status !== 'refused' && <Cell>
        {saved && !msg ? <p className="small">{saved.change ? 'This answer and its changes are saved in the data.' : 'This answer is saved.'}</p> : msg?.ok ? null : <Bar>
          {p && <Button kind="primary" disabled={busy} onClick={() => store(true)}>Save the changes and this answer</Button>}
          {t.answer && <Button disabled={busy} onClick={() => store(false)}>{p ? 'Save only the answer' : 'Save this answer'}</Button>}</Bar>}
        {msg && <p className={`small${msg.ok ? '' : ' err'}`} role="status" style={{ whiteSpace: 'pre-line' }}>{msg.text}</p>}</Cell>}
    </Grid>
  );
}
