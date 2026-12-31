/** What can be found in one industry, and what search reads about each of them. */
import type { SearchItem } from '@/components/ctx';
import { human } from '@/lib/format';
import type { Model } from '@/lib/model';
import { nav } from '@/lib/nav';
import { finder, type Doc, type Finder } from './find';

export function industryItems(m: Model): { item: SearchItem; doc: Doc }[] {
  const base = `/${m.ind.slug}`, one = (item: SearchItem, text = '') => ({ item, doc: { id: item.id, name: item.name, ticker: item.ticker, text } });
  return [
    ...nav(m.ind).flatMap(g => g.items).map(i => one({ id: i.href, name: i.label, hint: 'Page', href: i.href, kind: null, ticker: null, focus: false, deg: 0 })),
    ...m.topics.map(t => one({ id: `t:${t.id}`, name: t.name, hint: 'Topic', href: `${base}/topics/${t.id}`, kind: null, ticker: null, focus: false, deg: t.core.length }, t.blurb)),
    ...m.nodes.map(n => one({ id: n.id, name: n.name, hint: human(n.type), href: `${base}/entities/${n.id}`, kind: n.kind, ticker: n.ticker, focus: n.focus, deg: n.deg }, n.desc ?? '')),
  ];
}
const made = new WeakMap<Model, Finder>();
/** Read once for each version of the data, and then kept. */
export function industryFinder(m: Model): Finder {
  let f = made.get(m);
  if (!f) made.set(m, f = finder(industryItems(m).map(x => x.doc)));
  return f;
}
