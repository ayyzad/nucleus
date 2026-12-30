'use client';
/** Puts a research file into the site, or takes the last one back out. */
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { full } from '@/lib/site';
import { Button, FileButton } from '../controls';
import { Bar, Cell, Grid } from '../layout';

async function send(init: RequestInit): Promise<string[]> {
  let res: Response;
  try { res = await fetch(full('/api/desk'), init); } catch { throw new Error('No connection to the site. Check your network and try again.'); }
  const out = await res.json().catch(() => null);
  if (!res.ok) throw new Error(out?.error ?? `The site answered ${res.status}.`);
  return out.parts;
}
const packed = (f: File) => new Response(f.stream().pipeThrough(new CompressionStream('gzip'))).blob();

export function Load({ undo }: { /** What the last load was, when it can be taken back. */ undo: string | null }) {
  const router = useRouter(), [busy, setBusy] = useState(''), [said, setSaid] = useState<{ ok: boolean; text: string } | null>(null), [sure, setSure] = useState(false);
  const run = async (what: string, fn: () => Promise<string>) => {
    setBusy(what); setSaid(null); setSure(false);
    try { setSaid({ ok: true, text: await fn() }); router.refresh(); } catch (e) { setSaid({ ok: false, text: (e as Error).message }); }
    setBusy('');
  };
  return (
    <Grid><Cell>
      <h2>Load a research file</h2>
      <p className="muted">A JSON file with some or all of the parts. Parts it leaves out stay as they are. It is checked first, and nothing changes if a check fails.</p>
      <Bar>
        <FileButton accept=".json,application/json" disabled={!!busy} onFile={f => run('Loading…', async () => { const parts = await send({ method: 'POST', body: await packed(f), headers: { 'content-type': 'application/gzip' } }); return parts.length ? `Loaded. Changed: ${parts.join(', ')}.` : 'Loaded. Nothing in it was different.'; })}>Choose a file</FileButton>
        {undo && (sure ? <><span className="small">Take back the load of {undo}?</span><Button onClick={() => run('Taking it back…', async () => `Taken back: ${(await send({ method: 'DELETE' })).join(', ')}.`)}>Yes, take it back</Button><Button kind="ghost" onClick={() => setSure(false)}>Keep it</Button></> : <Button kind="ghost" disabled={!!busy} onClick={() => setSure(true)}>Take back the last load</Button>)}
      </Bar>
      {busy && <p className="small muted" role="status">{busy}</p>}{said && <p className={`notice${said.ok ? '' : ' err'}`} role={said.ok ? 'status' : 'alert'}>{said.text}</p>}
    </Cell></Grid>
  );
}
