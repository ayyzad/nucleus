/** The whole map: every item that is not a single fact, day or city, and every link between two of them. */
import type { IconName, MarkName } from './icons';
import { GROUPS, inTheme, linkCount, isCity, ORDER, type Group, type Kind } from './model';
import { go, type Scope } from './scope';

const KINDS = [['company', 'Companies', 'company', 'comp'], ['topic', 'Topics', 'topic', 'ideas'], ['idea', 'Ideas', 'idea', 'ideas'], ['belief', 'Beliefs', 'belief', 'ideas'], ['gov', 'Government', 'gov', 'rules'], ['place', 'Places', 'place', 'own'], ['person', 'People', 'person', 'comp'], ['lead', 'Leads', 'lead', 'ideas']] as const satisfies readonly (readonly [Kind, string, IconName, Group])[];
export type MapKind = (typeof KINDS)[number][0];
export interface Dot { id: string; kind: MapKind; icon: IconName; word: string; name: string; href: string; /** All its links, also those to facts and dates. */ n: number; about?: string; ticker?: string }
/** One link, with its words and its group as seen from each end. */
export interface Line { a: string; b: string; say: string; back: string; from: Group; to: Group; when?: 'past' | 'plan' }

export interface WholeMap { dots: Dot[]; lines: Line[]; kinds: { id: MapKind; label: string; icon: IconName; tone: Group; n: number }[]; groups: { id: Group; short: string; title: string; mark: MarkName | IconName }[] }

export function whole(s: Scope): WholeMap {
  const { x } = s, items = KINDS.flatMap(([k]) => x.all[k]).filter(i => inTheme(i, s.theme) && !isCity(x, i)), have = new Set(items.map(i => i.key)), lines: Line[] = [];
  for (const i of items) for (const l of x.links.get(i.key) ?? []) {
    // both ends hold the link, so it is taken from the one that comes first
    if (!have.has(l.to) || i.key >= l.to) continue;
    const other = x.links.get(l.to)?.find(o => o.to === i.key && o.say === l.back && o.back === l.say);
    lines.push({ a: i.key, b: l.to, say: l.say, back: l.back, from: l.group, to: other?.group ?? l.group, when: l.when });
  }
  const linked = new Set(lines.flatMap(l => [l.a, l.b]));
  const dots = items.filter(i => linked.has(i.key)).map(i => ({ id: i.key, kind: i.kind as MapKind, icon: i.icon, word: i.word, name: i.name, href: go({ ...s, view: 'explore' }, i), n: linkCount(x, i.key), about: i.about, ticker: i.ticker }));
  return {
    dots, lines, kinds: KINDS.map(([id, label, icon, tone]) => ({ id, label, icon, tone, n: dots.filter(d => d.kind === id).length })).filter(k => k.n),
    groups: ORDER.filter(g => lines.some(l => l.from === g || l.to === g)).map(id => ({ id, ...GROUPS[id] })),
  };
}
