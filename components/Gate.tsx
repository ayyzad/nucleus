'use client';
/** Sign-in and set-up state for the parts of the site that spend money or change data. */
import { useCallback, useEffect, useState, type ReactNode } from 'react';

interface Setup { signedIn: boolean; missing: { what: string; fix: string }[] }
export async function call<T>(url: string, body?: object): Promise<T> {
  let res: Response;
  try { res = await fetch(url, body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : { cache: 'no-store' }); }
  catch { throw new Error('No connection to the site. Check your network and try again.'); }
  const out = await res.json().catch(() => null);
  if (!res.ok) throw Object.assign(new Error(out?.error ?? `The site answered ${res.status}.`), { status: res.status });
  return out as T;
}

export function useSetup() {
  const [setup, set] = useState<Setup | null>(null), [error, setError] = useState<string | null>(null);
  const load = useCallback(() => { call<Setup>('/api/setup').then(s => { set(s); setError(null); }, e => setError(e.message)); }, []);
  useEffect(load, [load]);
  return { setup, error, reload: load };
}

/** Shows what is missing or a password box, and the children once neither is needed. */
export function Gate({ state, what, only, children }: { state: ReturnType<typeof useSetup>; what: string; only?: string[]; children: ReactNode }) {
  const { setup, error, reload } = state;
  const [pw, setPw] = useState(''), [bad, setBad] = useState<string | null>(null), [busy, setBusy] = useState(false);
  if (error) return <div className="cells"><div className="cell"><p className="small">{error}</p><button className="btn" style={{ marginTop: 10 }} onClick={reload}>Try again</button></div></div>;
  if (!setup) return <div className="cells"><div className="cell muted small" aria-live="polite">Checking access…</div></div>;
  const missing = setup.missing.filter(m => !only || only.includes(m.what));
  if (missing.length) return (
    <div className="cells"><div className="cell"><h2>{what} is not set up yet</h2><p className="muted small" style={{ margin: '6px 0 12px' }}>The rest of the site works without it. The <a className="link" href="/setup">set-up page</a> has the steps.</p>
      <dl className="kv">{missing.map(m => <div key={m.what} style={{ display: 'contents' }}><dt>{m.what}</dt><dd>{m.fix}</dd></div>)}</dl></div></div>
  );
  if (!setup.signedIn) return (
    <div className="cells"><form className="cell" onSubmit={async e => { e.preventDefault(); setBusy(true); setBad(null); try { await call('/api/login', { password: pw }); reload(); } catch (x) { setBad((x as Error).message); } setBusy(false); }}>
      <label htmlFor="pw"><h2>Sign in to use {what.toLowerCase()}</h2></label><p className="muted small" style={{ margin: '6px 0 12px' }}>It can spend money and change the data, so it needs the site password.</p>
      <div className="filters"><input id="pw" className="inp" type="password" autoComplete="current-password" value={pw} onChange={e => setPw(e.target.value)} aria-invalid={!!bad} aria-describedby="pw-bad" /><button className="btn primary" disabled={busy || !pw}>Sign in</button></div>
      <p id="pw-bad" className="small err" role="alert">{bad}</p></form></div>
  );
  return <>{children}</>;
}
