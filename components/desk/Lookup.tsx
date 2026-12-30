'use client';
/** Search and filters whose answer comes from the server, so a page never carries everything it could show. */
import { usePathname, useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { Button, Form, Pick, Search } from '../controls';
import { Bar } from '../layout';

export function Lookup({ q, hint, pick }: { q: string; hint: string; /** One more choice, kept in the address under `name`. */ pick?: { name: string; label: string; value: string; options: [string, string][] } }) {
  const router = useRouter(), path = usePathname(), [text, setText] = useState(q), [busy, start] = useTransition();
  const go = (change: Record<string, string>) => {
    const all = new URLSearchParams(Object.entries({ q: text.trim(), ...(pick && { [pick.name]: pick.value }), ...change }).filter(([, v]) => v));
    start(() => router.push(all.size ? `${path}?${all}` : path, { scroll: false }));
  };
  return (
    <Form onSubmit={e => { e.preventDefault(); go({}); }}><Bar>
      <Search value={text} set={v => { setText(v); if (!v && q) go({ q: '' }); }} hint={hint} /><Button type="submit" disabled={busy}>Search</Button>
      {pick && <Pick label={pick.label} value={pick.value} options={pick.options} onChange={v => go({ [pick.name]: v })} />}
      {busy && <span className="small muted" role="status">Looking…</span>}
    </Bar></Form>
  );
}
