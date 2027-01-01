/** What stands around one item in its map: one box for each group of links. Where the boxes go is worked out in MapView. */
import type { ReactNode } from 'react';
import { ROWS, type Box } from '@/lib/explore/fit';
import type { IconName } from '@/lib/explore/icons';
import { GROUPS, linksOf, second, type Group, type Item, type Kind, type Link as L } from '@/lib/explore/model';
import { go, type Scope } from '@/lib/explore/scope';
import { OPEN_HEAD } from '@/lib/explore/ties';
import { day, joined, linkWord, nameOf, type Joined } from './build';
import { counts, doing, titleOf } from './Item';
import { MapView } from './MapView';

/** Titles that say exactly how the names under them are linked to the item in the middle. */
function exact(i: Item, kind: Kind): string | undefined {
  if (i.kind === 'idea') return { topic: 'Topics of this idea', belief: 'Beliefs it is based on', lead: 'The lead it came from', forecast: undefined }[kind as string];
  if (i.kind === 'belief') return { topic: 'Topics it is about', idea: 'Ideas based on it' }[kind as string];
  if (['company', 'topic', 'gov', 'place'].includes(i.kind)) return { idea: `Ideas about ${i.name}`, belief: `Beliefs about ${i.name}`, lead: `Leads about ${i.name}` }[kind as string];
  return undefined;
}
const TOP: Group[] = ['bull', 'supports', 'more'], END: Group[] = ['bear', 'contradicts', 'less'];
const ICON: Partial<Record<Kind, IconName>> = { idea: 'idea', topic: 'topic', belief: 'belief', lead: 'lead', company: 'company', person: 'person', gov: 'gov', place: 'place' };

function boxesOf(s: Scope, i: Item): { boxes: Box[]; above?: Box; below?: Box } {
  const { x } = s, all = counts(s, i.key).map(c => c.g), me = nameOf(s, i), person = i.kind === 'person', top = [...TOP, ...(person ? ['agree' as Group] : [])].find(g => all.includes(g)), end = [...END, ...(person ? ['disagree' as Group] : [])].find(g => all.includes(g)), out: Box[] = [];
  const full = (g: Group) => `${go(s, i, 'page')}#${g}`;
  const row = (j: Joined, plain: boolean): Box['rows'][number] => ({ icon: j.i.icon, name: j.i.name, href: nameOf(s, j.i).href, right: j.i.kind === 'date' ? day(x, j.i.on!) : undefined, ...(!plain && { leg: { say: j.links[0].back, i: me, past: j.links[0].when === 'past', more: j.links.length - 1 } }) });
  const box = (g: Group, title: string, links: L[], plain: boolean, mark: Box['mark'] = GROUPS[g].mark, most = ROWS, id = g as string): Box => { const list = joined(s, links), does = i.kind === 'fact' && (g === 'more' || g === 'less') ? doing(s, i, g) : [], [only] = does.length === 1 ? does : []; return { id, tone: only?.tone ?? g, mark: only?.mark ?? mark, title, n: list.length, href: full(g), rows: list.slice(0, most).map(j => row(j, plain)) }; };
  const one = (g: Group) => box(g, titleOf(s, i, g), linksOf(x, i.key, g), true);
  for (const g of all) {
    if (g === top || g === end) continue;
    const links = linksOf(x, i.key, g), by = <K,>(of: (l: L) => K) => { const m = new Map<K, L[]>(); links.forEach(l => m.set(of(l), [...(m.get(of(l)) ?? []), l])); return m; };
    if (g === 'facts') { out.push(box(g, titleOf(s, i, g), links, true)); continue; }
    if (['bull', 'bear', 'supports', 'contradicts', 'more', 'less', 'agree', 'disagree', 'forecasts', 'quotes', 'dates'].includes(g)) { const mixed = g === 'forecasts' && (i.kind === 'idea' || i.kind === 'belief'); out.push(box(g, g === 'dates' && links.length === 1 ? 'Next date' : titleOf(s, i, g), links, !mixed)); continue; }
    if (g === 'ideas') { for (const [kind, ls] of by(l => x.item.get(l.to)!.kind)) { const heads = new Set(ls.map(l => l.head)), t = exact(i, kind) ?? (heads.size === 1 ? ls[0].head : undefined); out.push(box(g, t ?? { topic: 'Topics', idea: 'Ideas', belief: 'Beliefs', lead: 'Leads' }[kind as string] ?? titleOf(s, i, g), ls, !!t, ICON[kind], ROWS, `${g}-${kind}`)); } continue; }
    const heads = by(l => l.head), exactly = heads.size === 1 && links[0].head;
    if (g === 'supply' && !exactly && heads.size <= 4 && i.kind !== 'topic') { for (const [h, ls] of heads) out.push(box(g, h ?? (ls.every(l => l.when === 'plan') ? OPEN_HEAD : titleOf(s, i, g)), ls, !!h, undefined, ROWS, `${g}-${h}`)); continue; }
    out.push(box(g, titleOf(s, i, g), links, !!exactly));
  }
  return { boxes: out, above: top && one(top), below: end && one(end) };
}
export function ItemMap({ s, i }: { s: Scope; i: Item }): ReactNode {
  return <MapView center={{ icon: i.icon, word: i.word, right: linkWord(s, i.key), name: i.name, about: i.about ?? (i.full !== i.name ? i.full : undefined) }} {...boxesOf(s, i)} second={second(s.x, s.theme)} />;
}
