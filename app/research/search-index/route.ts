import type { SearchItem } from '@/components/ctx';
import { readable } from '@/lib/desk/page';
import { explore, linkCount, LISTS, type Kind } from '@/lib/explore/model';
import { to } from '@/lib/explore/scope';
import { shelves } from '@/lib/explore/shelf';

export const dynamic = 'force-dynamic';

/** A signal is found by its topic, so it is not in here twice. */
const KINDS: Kind[] = ['theme', 'idea', 'company', 'topic', 'person', 'belief', 'gov', 'place', 'lead', 'forecast', 'date', 'cause', 'fact', 'quote'];
export async function GET() {
  const m = await readable();
  if (!m) return Response.json({ error: 'Sign in first.' }, { status: 401 });
  const x = explore(m), plain = { kind: null, ticker: null, focus: false, deg: 0 }, page = (path: string, name: string, icon: SearchItem['icon']): SearchItem => ({ ...plain, id: `p:${path}`, name, hint: 'Page', href: to(path), icon });
  const items: SearchItem[] = [
    ...LISTS.filter(l => x.all[l.kind].length).map(l => page(l.path, l.label, l.icon)),
    page('library', 'Library', 'library'), page('network', 'Whole map', 'map'), page('how-it-works', 'How This All Works', 'help'),
    ...shelves(m.d).map(b => page(b.path, b.name, b.icon)),
    ...KINDS.flatMap(k => x.all[k]).map(i => ({ ...plain, id: i.key, name: i.name, hint: i.word, href: to(i.path), icon: i.icon, ticker: i.ticker ?? null, deg: i.kind === 'theme' ? x.d.facts.length : linkCount(x, i.key) })),
    ...m.d.methods.map(o => ({ ...plain, id: `m:${o.id}`, name: o.name, hint: 'Method', href: to(`methods/${o.id}`), icon: 'flask' as const })),
    ...m.d.videos.map(v => ({ ...plain, id: `v:${v.id}`, name: v.title, hint: 'Video', href: to(`videos?q=${encodeURIComponent(v.title)}`), icon: 'play' as const })),
  ];
  return Response.json(items, { headers: { 'cache-control': 'private, no-store' } });
}
