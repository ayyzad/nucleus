'use client';
import { useEffect } from 'react';
import { Button } from '@/components/controls';
import { Bar } from '@/components/layout';
export default function Failed({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => console.error(error), [error]);
  return <main className="page"><h1>This page could not load</h1><p className="muted" style={{ maxWidth: '60ch' }}>The database may not have answered. If it was asleep, a second try is usually enough. If it keeps happening, the host’s log has the details.</p><Bar><Button kind="primary" onClick={() => { reset(); window.location.reload(); }}>Try again</Button></Bar></main>;
}
