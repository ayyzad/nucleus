'use client';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { call } from './Gate';

function useJob() {
  const [busy, setBusy] = useState(false), [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null), router = useRouter();
  const run = async (f: () => Promise<string>) => { setBusy(true); setMsg(null); try { setMsg({ ok: true, text: await f() }); router.refresh(); } catch (e) { setMsg({ ok: false, text: (e as Error).message }); } setBusy(false); };
  return { busy, run, note: msg && <p className={`small${msg.ok ? '' : ' err'}`} role={msg.ok ? 'status' : 'alert'} style={{ whiteSpace: 'pre-line', marginTop: 10 }}>{msg.text}</p> };
}

export function LoadData({ names }: { names: string[] }) {
  const { busy, run, note } = useJob(), [file, setFile] = useState<File | null>(null);
  return (
    <form className="cells" onSubmit={e => { e.preventDefault(); if (file) run(async () => {
      let data: object;
      try { data = JSON.parse(await file.text()); } catch { throw new Error('That is not a JSON file.'); }
      const r = await call<{ slug: string; entities: number }>('/api/import', data); // sent without its line breaks, which keeps it well under the host's limit
      return `Loaded ${r.entities} entities.`;
    }); }}>
      <div className="cell"><label className="small" htmlFor="data-file">Data file for {names.join(' or ')}</label>
        <div className="filters" style={{ marginTop: 8 }}><input id="data-file" className="inp" type="file" accept="application/json,.json" onChange={e => setFile(e.target.files?.[0] ?? null)} /><button className="btn primary" disabled={busy || !file}>{busy ? 'Checking and saving…' : 'Load it'}</button></div>{note}</div>
    </form>
  );
}

export function CreateAnalyst({ again }: { again: boolean }) {
  const { busy, run, note } = useJob();
  return <div className="cells"><div className="cell"><button className="btn primary" disabled={busy} onClick={() => run(async () => { await call('/api/analyst', {}); return 'Ready.'; })}>{busy ? 'Working…' : again ? 'Update the analyst' : 'Create the analyst'}</button>{note}</div></div>;
}
