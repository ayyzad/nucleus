'use client';
/** Sign-in and set-up state for the parts of the site that spend money or change data. */
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { full } from '@/lib/site';
import { Button, Password } from './controls';
import { Cell, Grid } from './layout';

interface Setup { signedIn: boolean; missing: { what: string; fix: string }[] }
export async function call<T>(url: string, body?: object): Promise<T> {
  let res: Response;
  try { res = await fetch(full(url), body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : { cache: 'no-store' }); }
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
  if (error) return <Grid><Cell><p className="small">{error}</p><Button onClick={reload}>Try again</Button></Cell></Grid>;
  if (!setup) return <Grid><Cell className="muted small" aria-live="polite">Checking access…</Cell></Grid>;
  const missing = setup.missing.filter(m => !only || only.includes(m.what));
  if (missing.length) return (
    <Grid><Cell><h2>{what} is not set up yet</h2><p className="muted small">The rest of the site works without it.</p>
      <dl className="kv">{missing.map(m => <div key={m.what} style={{ display: 'contents' }}><dt>{m.what}</dt><dd>{m.fix}</dd></div>)}</dl></Cell></Grid>
  );
  if (!setup.signedIn) return <Password label={<h2>Sign in to use {what.toLowerCase()}</h2>} note="It can spend money and change the data, so it needs the site password." send={async password => { await call('/api/login', { password }); reload(); }} />;
  return <>{children}</>;
}
