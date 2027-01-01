/** All themes beside each other: how much each one holds, and which of them have the most in common. */
import type { IconName } from '@/lib/explore/icons';
import { inTheme, keyOf, linkCount, LISTS, themeAt, type Item, type Kind } from '@/lib/explore/model';
import { within } from '@/lib/explore/menu';
import { go, to, type Scope } from '@/lib/explore/scope';
import { sum } from '@/lib/found/pick';
import { foundMonths } from '@/lib/live';
import { nameOf, plural } from './build';
import { Hero, type Box } from './Item';
import { Bands, share } from './Page';
import { Chip, cx, Head, Ico, Panel, Row, Tie } from './parts';

const SHOWN: [Kind, IconName, string, string][] = [['idea', 'idea', 'idea', 'ideas'], ['company', 'company', 'company', 'companies'], ['topic', 'topic', 'topic', 'topics'], ['fact', 'news', 'fact', 'facts']];
export async function Themes({ s }: { s: Scope }) {
  const read = (await foundMonths()).flatMap(m => m.brief.tally);
  const { x } = s, all = LISTS.filter(l => l.kind !== 'theme').flatMap(l => x.all[l.kind]);
  const list = x.broad.length ? x.broad : x.themes, inside = (id: string) => x.themes.filter(t => t.in === id), small = x.themes.filter(t => t.in).length;
  const held = (i: Item) => all.filter(o => inTheme(o, i.id)), fine = x.themes.map(t => themeAt(x, t.id)!).map(i => ({ i, items: held(i) }));
  const lead = (id: string) => { const l = x.d.themes.find(t => t.id === id)?.leads_to?.[0]; return l && keyOf(x.m, l.thing); };
  const themes = list.map(t => themeAt(x, t.id)!).map(i => { const items = held(i), keys = new Set(items.map(o => o.key)); return { i, items, links: ends(x.links, keys), most: items.reduce<Item | undefined>((a, b) => (a && linkCount(x, a.key) >= linkCount(x, b.key) ? a : b), undefined) }; });
  const pairs = fine.flatMap((a, n) => fine.slice(n + 1).map(b => ({ a: a.i, b: b.i, n: a.items.filter(o => inTheme(o, b.i.id)).length }))).filter(p => p.n).sort((p, q) => q.n - p.n).slice(0, 5), top = [...themes].sort((a, b) => b.links - a.links)[0];
  const at = (i: Item) => ({ ...nameOf(s, i), href: to(`themes/${i.id}`) }), boxes: Box[] = [];
  if (top) boxes.push({ icon: 'theme', label: 'Most linked', value: `${top.i.name}, ${plural(top.links, 'link')}`, href: to(`themes/${top.i.id}`) });
  if (pairs[0]) boxes.push({ icon: 'theme', label: 'Overlap the most', value: `${pairs[0].a.name} and ${pairs[0].b.name}, ${plural(pairs[0].n, 'item')} in both` });
  return (
    <div className="x-grid" data-kind="theme">
      <Hero icon="theme" word="Themes" title={small ? `${themes.length} broad themes` : `All ${themes.length} themes`} about={small ? `They hold ${small} smaller ones. An item can be in more than one.` : 'Broad fields that group many topics. An item can be in more than one.'} boxes={boxes} sum="Themes that share the most">
        <ul className="x-pairs">{pairs.map(p => <li key={p.a.id + p.b.id}><Chip i={at(p.a)} /><i role="img" aria-label={`shares ${plural(p.n, 'item')} with`} /><Chip dash i={at(p.b)} /></li>)}</ul>
      </Hero>
      <Bands rows={share(themes, 3).map(row => <Row key={row[0].i.key} cols={row.map(() => 1)}>{row.map(({ i, items, links, most }) => (
        <Panel key={i.key}><Head mark="theme" title={i.name} note={i.about} right={plural(links, 'link')} open={to(`themes/${i.id}`)} />
          <div className="x-theme"><ul>{SHOWN.map(([kind, icon, word, many]) => { const n = items.filter(o => o.kind === kind).length; return <li key={kind} className={cx(!n && 'zero')}><Ico n={icon} />{plural(n, word, many)}</li>; })}{read.length > 0 && <li><Ico n="fact" />{sum(read, { themes: within(x, i.id) }).toLocaleString('en-US')} from articles</li>}</ul>{lead(i.id) ? <Tie say="leads to" i={nameOf(s, lead(i.id)!)} /> : most && <Tie say="most linked" i={{ ...nameOf(s, most), href: go(s, most) }} />}{inside(i.id).length > 0 && <div className="x-inside"><span>Open just</span>{inside(i.id).map(t => <Chip key={t.id} i={{ icon: 'theme', name: t.name, href: to(`themes/${t.id}`) }} />)}</div>}</div>
        </Panel>))}</Row>)} />
    </div>
  );
}
/** How many different links have at least one end among these items. */
function ends(links: Map<string, { to: string }[]>, keys: Set<string>) {
  let n = 0;
  for (const k of keys) for (const l of links.get(k) ?? []) if (!keys.has(l.to) || k < l.to) n++;
  return n;
}
