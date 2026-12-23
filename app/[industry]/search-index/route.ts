import type { SearchItem } from '@/components/ctx';
import { homeOf } from '@/industries';
import { human } from '@/lib/format';
import { nav } from '@/lib/nav';
import { load, onFirstVisit, type PageProps } from '@/lib/page';

export const dynamic = 'force-static';
export const generateStaticParams = onFirstVisit;

/** Loaded the first time search is opened, so it does not weigh on every page. */
export async function GET(_: Request, { params }: PageProps) {
  const { m, ind, base } = await load(params);
  const items: SearchItem[] = [
    ...nav(ind, homeOf(ind.slug)).flatMap(g => g.items).map(i => ({ id: i.href, name: i.label, hint: 'Page', href: i.href, kind: null, ticker: null, focus: false, deg: 0 })),
    ...m.topics.map(t => ({ id: `t:${t.id}`, name: t.name, hint: 'Topic', href: `${base}/topics/${t.id}`, kind: null, ticker: null, focus: false, deg: t.core.length })),
    ...m.nodes.map(n => ({ id: n.id, name: n.name, hint: human(n.type), href: `${base}/entities/${n.id}`, kind: n.kind, ticker: n.ticker, focus: n.focus, deg: n.deg })),
  ];
  return Response.json(items);
}
