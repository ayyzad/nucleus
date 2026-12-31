/** An item in the middle and everything linked to it around it. Every place is worked out from fixed heights, so nothing has to be measured in the browser. */
import Link from 'next/link';
import type { CSSProperties, ReactNode } from 'react';
import type { IconName, MarkName } from '@/lib/explore/icons';
import { GROUPS, linksOf, type Group, type Item, type Kind, type Link as L } from '@/lib/explore/model';
import { go, type Scope } from '@/lib/explore/scope';
import { day, joined, linkWord, nameOf, type Joined } from './build';
import { counts, titleOf } from './Item';
import { cx, Head, Ico, Leg, Line, type Name } from './parts';
import { OPEN_HEAD } from '@/lib/explore/ties';

/** One group of links. Rows are plain names where the title says how they are linked, and else each row says it. */
export interface Box { id: string; tone: Group; mark: IconName | MarkName; title: string; n: number; href?: string; rows: { icon: IconName; name: string; href: string; right?: string; leg?: { say: string; i: Name; past?: boolean; more: number } }[] }
export interface Center { icon: IconName; word: string; right: string; name: string; about?: string }

const W = 1176, BOX = 320, X = [24, 428, 832], HEAD = 48, LINE = 40, PAD = 16, LEG = 80, GAP = 24, EDGE = 32;
const tall = (b: Box) => 2 + (b.rows.length ? HEAD + (b.rows[0].leg ? b.rows.length * LEG - 1 : PAD + b.rows.length * LINE) : HEAD - 1);
const pc = (x: number) => `${(x / W) * 100}%`;

export function MapView({ center, boxes, above, below, counts: top }: { center: Center; boxes: Box[]; above?: Box; below?: Box; counts: { tone?: Group; icon?: IconName; label: string; n: number }[] }) {
  const sides: Box[][] = [[], []], high = [0, 0];
  // each group goes to the side that is still shorter, so both end at about the same height
  for (const b of boxes) { const at = high[0] <= high[1] ? 0 : 1; sides[at].push(b); high[at] += tall(b) + GAP; }
  const nameLines = Math.ceil(center.name.length / 24), aboutLines = center.about ? Math.min(4, Math.ceil(center.about.length / 38)) : 0, mid = HEAD + 36 + nameLines * 30 + (aboutLines ? 6 + aboutLines * 20 : 0) + 2, wing = Math.max(above ? tall(above) : 0, below ? tall(below) : 0);
  const H = Math.max(...high.map(h => h - GAP), above || below ? mid + 2 * (wing + 72) : mid + 80) + 2 * EDGE, cy = H / 2;
  const placed = sides.flatMap((col, c) => { const sum = col.reduce((n, b) => n + tall(b), 0), gap = col.length > 1 ? Math.min(56, (H - 2 * EDGE - sum) / (col.length - 1)) : 0; let y = (H - sum - gap * (col.length - 1)) / 2; return col.map(b => { const at = { b, x: X[c * 2], y: Math.round(y), h: tall(b), right: c === 1 }; y += at.h + gap; return at; }); });
  const nodes = [...placed, ...(above ? [{ b: above, x: X[1], y: EDGE, h: tall(above), right: false }] : []), ...(below ? [{ b: below, x: X[1], y: H - EDGE - tall(below), h: tall(below), right: false }] : [])];
  const curve = (p: (typeof placed)[number]) => { const from = p.right ? p.x : p.x + BOX, end = p.right ? X[1] + BOX : X[1], y = p.y + HEAD / 2 + 1, half = (from + end) / 2; return `M${from} ${y}C${half} ${y} ${half} ${cy} ${end} ${cy}`; };
  const dot = (x: number, y: number, tone: Group, k: string) => <span key={k} className={`x-dot t-${tone}`} style={{ left: pc(x), top: y }} />;
  return (
    <>
      {top.length > 0 && <ul className="x-mapc">{top.map(c => <li key={c.label}>{c.icon ? <Ico n={c.icon} /> : <i className={`t-${c.tone}`} />}{c.label}<b>{c.n}</b></li>)}</ul>}
      <div className="x-map" style={{ '--h': `${H}px` } as CSSProperties}>
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true">
          {placed.map(p => <path key={p.b.id} className={`t-${p.b.tone}`} d={curve(p)} />)}
          {above && <path className={`t-${above.tone}`} d={`M${W / 2} ${EDGE + tall(above)}V${cy - mid / 2}`} />}{below && <path className={`t-${below.tone}`} d={`M${W / 2} ${H - EDGE - tall(below)}V${cy + mid / 2}`} />}
        </svg>
        <div className="x-node center" style={at(X[1], cy, mid)}><div className="x-kind"><Ico n={center.icon} /><span>{center.word}</span><span className="x-side">{center.right}</span></div><h1>{center.name}</h1>{center.about && <p style={{ WebkitLineClamp: aboutLines }}>{center.about}</p>}</div>
        {nodes.map(p => <section key={p.b.id} className="x-node" style={at(p.x, p.y, p.h)}><Head mark={p.b.mark} tone={p.b.tone} title={p.b.title} right={p.b.n > p.b.rows.length ? `All ${p.b.n}` : p.b.n} href={p.b.n > p.b.rows.length ? p.b.href : undefined} />
          {p.b.rows.length > 0 && <ul className={cx(p.b.rows[0].leg ? 'x-cards' : 'x-lines')}>{p.b.rows.map(r => r.leg ? <li key={r.href + r.name} className="x-card"><Ico n={r.icon} /><Link className="x-n" href={r.href} prefetch={false}>{r.name}</Link><Leg say={r.leg.say} i={{ icon: r.leg.i.icon, name: r.leg.i.name }} past={r.leg.past}>{r.leg.more > 0 && <span className="x-chip soft count">+{r.leg.more}</span>}</Leg></li> : <Line key={r.href + r.name} icon={r.icon} name={r.name} href={r.href} right={r.right} />)}</ul>}
        </section>)}
        {placed.map(p => dot(p.right ? p.x : p.x + BOX, p.y + HEAD / 2 + 1, p.b.tone, p.b.id))}{above && dot(W / 2, EDGE + tall(above), above.tone, 'above')}{below && dot(W / 2, H - EDGE - tall(below), below.tone, 'below')}
      </div>
    </>
  );
}
const at = (x: number, y: number, h: number): CSSProperties => ({ '--x': pc(x), '--w': pc(BOX), '--y': `${y}px`, '--bh': `${h}px` } as CSSProperties);

/* ---------- One item ---------- */
const MOST = 4;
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
  const full = (g: Group) => `${go(s, i, 'page')}#${g}`, sided = !!(top || end);
  const row = (j: Joined, plain: boolean): Box['rows'][number] => ({ icon: j.i.icon, name: j.i.name, href: nameOf(s, j.i).href, right: j.i.kind === 'date' ? day(x, j.i.on!) : undefined, ...(!plain && { leg: { say: j.links[0].back, i: me, past: j.links[0].when === 'past', more: j.links.length - 1 } }) });
  const box = (g: Group, title: string, links: L[], plain: boolean, mark: Box['mark'] = GROUPS[g].mark, most = MOST, id = g as string): Box => { const list = joined(s, links); return { id, tone: g, mark, title, n: list.length, href: full(g), rows: list.slice(0, most).map(j => row(j, plain)) }; };
  const one = (g: Group) => box(g, titleOf(s, i, g), linksOf(x, i.key, g), true);
  for (const g of all) {
    if (g === top || g === end) continue;
    const links = linksOf(x, i.key, g), by = <K,>(of: (l: L) => K) => { const m = new Map<K, L[]>(); links.forEach(l => m.set(of(l), [...(m.get(of(l)) ?? []), l])); return m; };
    if (g === 'facts') { out.push(box(g, titleOf(s, i, g), links, true, undefined, sided && all.length > 4 ? 0 : MOST)); continue; }
    if (['bull', 'bear', 'supports', 'contradicts', 'more', 'less', 'agree', 'disagree', 'forecasts', 'quotes', 'dates'].includes(g)) { const mixed = g === 'forecasts' && (i.kind === 'idea' || i.kind === 'belief'); out.push(box(g, g === 'dates' && links.length === 1 ? 'Next date' : titleOf(s, i, g), links, !mixed)); continue; }
    if (g === 'ideas') { for (const [kind, ls] of by(l => x.item.get(l.to)!.kind)) { const heads = new Set(ls.map(l => l.head)), t = exact(i, kind) ?? (heads.size === 1 ? ls[0].head : undefined); out.push(box(g, t ?? { topic: 'Topics', idea: 'Ideas', belief: 'Beliefs', lead: 'Leads' }[kind as string] ?? titleOf(s, i, g), ls, !!t, ICON[kind], MOST, `${g}-${kind}`)); } continue; }
    const heads = by(l => l.head), exactly = heads.size === 1 && links[0].head;
    if (g === 'supply' && !exactly && heads.size <= 4 && i.kind !== 'topic') { for (const [h, ls] of heads) out.push(box(g, h ?? (ls.every(l => l.when === 'plan') ? OPEN_HEAD : titleOf(s, i, g)), ls, !!h, undefined, MOST, `${g}-${h}`)); continue; }
    out.push(box(g, titleOf(s, i, g), links, !!exactly));
  }
  return { boxes: out, above: top && one(top), below: end && one(end) };
}
export function ItemMap({ s, i }: { s: Scope; i: Item }): ReactNode {
  return <MapView center={{ icon: i.icon, word: i.word, right: linkWord(s, i.key), name: i.name, about: i.about ?? (i.full !== i.name ? i.full : undefined) }} {...boxesOf(s, i)} counts={counts(s, i.key).map(c => ({ tone: c.g, label: GROUPS[c.g].short, n: c.n }))} />;
}
