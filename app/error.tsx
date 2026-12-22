'use client';
import { useEffect } from 'react';
export default function Failed({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => console.error(error), [error]);
  return <main className="page"><h1>This page could not load</h1><p className="muted" style={{ maxWidth: '60ch' }}>The database may not have answered. If it was asleep, a second try is usually enough. If it keeps happening, the set-up page says what is wrong.</p><div className="filters"><button className="btn primary" onClick={() => { reset(); window.location.reload(); }}>Try again</button><a className="btn" href="/setup">Set-up page</a></div></main>;
}
