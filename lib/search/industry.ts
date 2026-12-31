/** What can be found in one industry, and what search reads about each of them. */
import type { SearchItem } from '@/components/ctx';
import { human } from '@/lib/format';
import type { Model } from '@/lib/model';
import { nav } from '@/lib/nav';
import { finder, type Doc, type Finder } from './find';

/** A topic with more in it than this, such as all people, says little about any one of them. */
const MANY = 90;

export function industryItems(m: Model): { item: SearchItem; doc: Doc }[] {
  const base = `/${m.ind.slug}`, one = (item: SearchItem, text = '', within?: string[]) => ({ item, doc: { id: item.id, name: item.name, kind: item.hint, ticker: item.ticker, text, within, links: item.deg } });
  // its own words are often one line, so what it does, its place in the chain and its topics are read with them
  const lane = new Map(m.lanes.map(l => [l.id, l.name])), topics = m.topics.filter(t => t.core.length <= MANY);
  return [
    ...nav(m.ind).flatMap(g => g.items).map(i => one({ id: i.href, name: i.label, hint: 'Page', href: i.href, kind: null, ticker: null, focus: false, deg: 0 })),
    ...m.topics.map(t => one({ id: `t:${t.id}`, name: t.name, hint: 'Topic', href: `${base}/topics/${t.id}`, kind: null, ticker: null, focus: false, deg: t.core.length }, t.blurb, [`t:${t.id}`])),
    ...m.nodes.map(n => { const its = topics.filter(t => t.coreSet.has(n.id)); return one({ id: n.id, name: n.name, hint: human(n.type), href: `${base}/entities/${n.id}`, kind: n.kind, ticker: n.ticker, focus: n.focus, deg: n.deg }, [n.desc, ...n.roles.map(human), lane.get(n.lane), ...its.map(t => t.name)].filter(Boolean).join('. '), its.map(t => `t:${t.id}`)); }),
  ];
}
const made = new WeakMap<Model, Finder>();
/** Read once for each version of the data, and then kept. */
export function industryFinder(m: Model): Finder {
  let f = made.get(m);
  if (!f) made.set(m, f = finder(industryItems(m).map(x => x.doc)));
  return f;
}
