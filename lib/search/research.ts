/** What can be found in the research, and what search reads about each of them. */
import type { SearchItem } from '@/components/ctx';
import type { DeskModel } from '@/lib/desk/model';
import { textOf } from '@/lib/desk/types';
import { explore, linkCount, linksOf, LISTS, type Kind } from '@/lib/explore/model';
import { to } from '@/lib/explore/scope';
import { shelves } from '@/lib/explore/shelf';
import { finder, type Doc, type Finder } from './find';

/** A signal is found by its topic, so it is not in here twice. */
const KINDS: Kind[] = ['theme', 'idea', 'company', 'topic', 'person', 'belief', 'gov', 'place', 'lead', 'forecast', 'date', 'cause', 'fact', 'quote'];
/** What an item is linked to helps to find it, if that has a name of its own. */
const NAMED = /^(theme|idea|company|topic|gov):/;

export function researchItems(m: DeskModel): { item: SearchItem; doc: Doc }[] {
  const x = explore(m), plain = { kind: null, ticker: null, focus: false, deg: 0 };
  const one = (item: SearchItem, text = '', near: string[] = []) => ({ item, doc: { id: item.id, name: item.name, kind: item.hint, ticker: item.ticker, text, near } });
  const page = (path: string, name: string, icon: SearchItem['icon'], text = '') => one({ ...plain, id: `p:${path}`, name, hint: 'Page', href: to(path), icon }, text);
  return [
    ...LISTS.filter(l => x.all[l.kind].length).map(l => page(l.path, l.label, l.icon)),
    ...(m.d.briefs.length ? [page('briefs', 'Briefs', 'brief', 'The news of each day')] : []),
    page('library', 'Library', 'library'), page('network', 'Whole map', 'map'), page('how-it-works', 'How This All Works', 'help'),
    ...shelves(m.d).map(b => page(b.path, b.name, b.icon, b.about)),
    ...KINDS.flatMap(k => x.all[k]).map(i => one(
      { ...plain, id: i.key, name: i.name, hint: i.word, href: to(i.path), icon: i.icon, ticker: i.ticker ?? null, deg: i.kind === 'theme' ? x.d.facts.length : linkCount(x, i.key) },
      [i.full !== i.name && i.full, i.about].filter(Boolean).join(' '), linksOf(x, i.key).filter(l => NAMED.test(l.to)).slice(0, 12).map(l => x.item.get(l.to)!.name),
    )),
    ...m.d.briefs.map(b => one({ ...plain, id: `b:${b.on}`, name: b.title, hint: 'Brief', href: to(`briefs/${b.on}`), icon: 'brief' }, [b.lead, ...textOf(b).flatMap(p => [p.head, p.say, p.reading]), ...[...b.updates, ...b.fresh].map(n => n.title)].filter(Boolean).join(' '))),
    ...m.d.methods.map(o => one({ ...plain, id: `m:${o.id}`, name: o.name, hint: 'Method', href: to(`methods/${o.id}`), icon: 'flask' }, `${o.use} ${o.topic}`)),
    ...m.d.videos.map(v => one({ ...plain, id: `v:${v.id}`, name: v.title, hint: 'Video', href: to(`videos?q=${encodeURIComponent(v.title)}`), icon: 'play' }, v.topic)),
  ];
}
const made = new WeakMap<DeskModel, Finder>();
/** Read once for each version of the research, and then kept. */
export function researchFinder(m: DeskModel): Finder {
  let f = made.get(m);
  if (!f) made.set(m, f = finder(researchItems(m).map(x => x.doc)));
  return f;
}
