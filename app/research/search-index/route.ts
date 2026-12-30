import type { SearchItem } from '@/components/ctx';
import { VERDICTS } from '@/components/desk/bits';
import { readable } from '@/lib/desk/page';
import { human } from '@/lib/format';
import { DESK, deskNav } from '@/lib/nav';

export const dynamic = 'force-dynamic';

export async function GET() {
  const m = await readable();
  if (!m) return Response.json({ error: 'Sign in first.' }, { status: 401 });
  const { d } = m, plain = { kind: null, ticker: null, focus: false, deg: 0 };
  const items: SearchItem[] = [
    ...deskNav(d).flatMap(g => g.items).map(i => ({ ...plain, id: i.href, name: i.label, hint: 'Page', href: i.href })),
    ...m.nodes.map(n => ({ id: n.id, name: n.name, hint: n.kind === 'idea' ? `Idea, ${VERDICTS[m.idea.get(n.id)!.verdict].name.toLowerCase()}` : human(n.type), href: n.kind === 'idea' ? `${DESK}/ideas/${n.id}` : `${DESK}/entities/${n.id}`, kind: n.kind, ticker: n.kind === 'idea' ? m.idea.get(n.id)!.ticker ?? null : n.ticker, focus: false, deg: n.deg })),
    ...d.calls.map(c => ({ ...plain, id: `f:${c.id}`, name: c.says, hint: `Forecast by ${m.thing.get(c.who)!.name}`, href: `${DESK}/forecasts/${c.id}` })),
    ...d.studies.map(s => ({ ...plain, id: `s:${s.id}`, name: s.title, hint: 'Test', href: `${DESK}/studies/${s.id}` })),
    ...d.methods.map(x => ({ ...plain, id: `m:${x.id}`, name: x.name, hint: 'Method', href: `${DESK}/methods/${x.id}` })),
    ...d.videos.map(v => ({ ...plain, id: `v:${v.id}`, name: v.title, hint: 'Video', href: `${DESK}/videos?q=${encodeURIComponent(v.title)}` })),
  ];
  return Response.json(items, { headers: { 'cache-control': 'private, no-store' } });
}
