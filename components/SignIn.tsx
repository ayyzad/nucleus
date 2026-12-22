'use client';
import { useState } from 'react';
import { call } from './Gate';

export function SignIn({ next }: { next: string }) {
  const [pw, setPw] = useState(''), [bad, setBad] = useState<string | null>(null), [busy, setBusy] = useState(false);
  return (
    <form className="cells" onSubmit={async e => { e.preventDefault(); setBusy(true); setBad(null); try { await call('/api/login', { password: pw }); window.location.assign(next); } catch (x) { setBad((x as Error).message); setBusy(false); } }}>
      <div className="cell"><label className="small" htmlFor="pw">Site password</label>
        <div className="filters" style={{ marginTop: 8 }}><input id="pw" className="inp" type="password" autoComplete="current-password" autoFocus value={pw} onChange={e => setPw(e.target.value)} aria-invalid={!!bad} aria-describedby="pw-bad" /><button className="btn primary" disabled={busy || !pw}>Sign in</button></div>
        <p id="pw-bad" className="small err" role="alert">{bad}</p></div>
    </form>
  );
}
