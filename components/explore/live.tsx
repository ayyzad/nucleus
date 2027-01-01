'use client';
/** Rows that open, and the small window with all links of a row. Rows come as plain facts and one list of names, so a long table stays light. */
import Link from 'next/link';
import { createContext, useContext, useState, type CSSProperties, type ReactNode } from 'react';
import { Popover } from '@base-ui/react/popover';
import { Press } from '@/components/controls';
import type { IconName, MarkName } from '@/lib/explore/icons';
import type { Group } from '@/lib/explore/model';
import { Chip, cx, Foot, Fx, Ico, Leg, Tie, Tile, type Name } from './parts';

/** Every item the rows name: its icon, its name and where it opens. And the links of the items that show theirs. */
export interface Names { i: Record<string, [icon: IconName, name: string, href?: string]>; l: Record<string, { /** All of them, also those left out here. */ n: number; rows: [say: string, to: string, past?: 1][] }> }
/** An article something was read in. `as` says what it is, where that matters. */
interface Read { url: string; host: string; title: string; quote?: string; as?: string }
export type Cell =
  /** A sentence. One line until the row opens. */
  | { t: 'text'; v: string; day?: string; read?: 1; src?: { url: string; host: string } | null; soft?: 1; /** Shown under it once open. */ more?: string[]; /** Everywhere it was read, if that is more than one page. */ from?: Read[] }
  /** Findings with a source each. One short answer until the row opens. */
  | { t: 'found'; v: string; all: { v: string; src: { url: string; host: string } | null }[] }
  /** An item. `about` shows under its name once the row is open. */
  | { t: 'name'; k: string; about?: string; tag?: string; src?: { url: string; host: string } | null }
  | { t: 'fx'; v: [word: string, mark: MarkName, tone: Group, items: string[]][] }
  /** Badges: the first one and how many more, then all. */
  | { t: 'chips'; v: string[]; /** A word that stands before some of them. */ fx?: Record<string, [word: string, mark: MarkName, tone: Group]> }
  /** The links of the row's items. `at` says which one to show while closed. */
  | { t: 'links'; of: string[]; at?: [item: number, link: number]; own?: 1 }
  /** How it is linked to one item, in one way or several. */
  | { t: 'tie'; v: [say: string, past?: 1][]; k: string }
  /** Only words: the first one and how many more, then all. */
  | { t: 'words'; v: [word: string, mark: MarkName, tone: Group][] }
  | { t: 'badge'; mark: MarkName | IconName; /** `thin` has no fill: not settled yet. */ tone: Group | 'thin'; v: string; k?: string; more?: string }
  /** A coloured square with a number beside it. */
  | { t: 'mark'; mark: MarkName; tone: Group; n: number }
  | { t: 'num'; v: string | number };
export interface RowOf { id: string; href?: string; cells: Cell[] }
export interface Col { name: string; w: number; right?: boolean; /** Left out on a phone until the row opens. */ late?: boolean }

const Ctx = createContext<Names>({ i: {}, l: {} });
const useName = () => { const { i } = useContext(Ctx); return (k: string): Name => { const n = i[k]; return n ? { icon: n[0], name: n[1], href: n[2] } : { icon: 'link', name: k } as unknown as Name; }; };
const WORDS: Partial<Record<IconName, [string, string]>> = { topic: ['topic', 'topics'], company: ['company', 'companies'], idea: ['idea', 'ideas'], belief: ['belief', 'beliefs'], forecast: ['forecast', 'forecasts'], lead: ['lead', 'leads'] };

/** All links of a row, in one window, grouped by the item they belong to. */
function AllLinks({ of, n }: { of: string[]; n: number }) {
  const names = useContext(Ctx), name = useName(), list = of.filter(k => names.l[k]?.n), all = list.reduce((a, k) => a + names.l[k].n, 0);
  return (
    <Popover.Root>
      <Popover.Trigger className="x-n-more" aria-label={`${n} more links`}>+{n}</Popover.Trigger>
      <Popover.Portal><Popover.Positioner className="x-pop-at" sideOffset={6} align="end" collisionPadding={12}><Popover.Popup className={cx('x-pop', list.length > 1 && 'wide')}>
        <div className="x-pop-h"><Popover.Title className="x-pop-t">All {all} links</Popover.Title>{list.length > 1 && <span>Grouped by item</span>}<Popover.Close className="x-pop-x" aria-label="Close"><Ico n="contradicts" /></Popover.Close></div>
        <div className="x-pop-b">{list.map(k => <div key={k}><Chip i={name(k)} /><div className="x-legs">{names.l[k].rows.map(([say, to, past], j) => <Leg key={j} say={say} i={name(to)} past={!!past} />)}{names.l[k].n > names.l[k].rows.length && <span className="x-leg"><span className="x-tie"><Link className="x-chip soft" href={name(k).href ?? '#'}><span>{names.l[k].n - names.l[k].rows.length} more</span></Link></span></span>}</div></div>)}</div>
      </Popover.Popup></Popover.Positioner></Popover.Portal>
    </Popover.Root>
  );
}

/** Every article something was read in, with the words it was read from. */
const AllSources = ({ of }: { of: Read[] }) => (
  <Popover.Root>
    <Popover.Trigger className="x-n-more" aria-label={`${of.length - 1} more articles`}>+{of.length - 1}</Popover.Trigger>
    <Popover.Portal><Popover.Positioner className="x-pop-at" sideOffset={6} align="end" collisionPadding={12}><Popover.Popup className="x-pop">
      <div className="x-pop-h"><Popover.Title className="x-pop-t">All {of.length} articles</Popover.Title><Popover.Close className="x-pop-x" aria-label="Close"><Ico n="contradicts" /></Popover.Close></div>
      <div className="x-pop-b">{of.map(f => <div key={f.url}>{f.title}{f.quote && <span className="x-sub">“{f.quote}”</span>}<Foot day={f.as} src={f} /></div>)}</div>
    </Popover.Popup></Popover.Positioner></Popover.Portal>
  </Popover.Root>
);

function Effects({ v, open }: { v: [string, MarkName, Group, string[]][]; open: boolean }) {
  const name = useName(), what = (ks: string[]) => { const one = name(ks[0]), w = WORDS[one.icon]; return ks.length === 1 ? <Named n={one} /> : <span className="x-name"><Ico n={one.icon} /><span>{ks.length} {w ? w[1] : 'items'}</span></span>; };
  if (!v.length) return <span className="x-none">–</span>;
  // closed: everything that shares the first word counts together. Open: one badge for each item
  if (open) return <span className="x-stack">{v.flatMap(([word, mark, tone, ks]) => ks.map(k => <Fx key={word + k} tone={tone} mark={mark} word={word}><Named n={name(k)} /></Fx>))}</span>;
  const [word, mark, tone, ks] = v[0], rest = v.slice(1).reduce((n, e) => n + e[3].length, 0);
  return <span className="x-one"><Fx tone={tone} mark={mark} word={word}>{what(ks)}</Fx>{rest > 0 && <span className="x-chip soft count">+{rest}</span>}</span>;
}
const Named = ({ n }: { n: Name }) => (n.href ? <Link className="x-name" href={n.href} prefetch={false}><Ico n={n.icon} /><span>{n.name}</span></Link> : <span className="x-name"><Ico n={n.icon} /><span>{n.name}</span></span>);

function Links({ c, open }: { c: Extract<Cell, { t: 'links' }>; open: boolean }) {
  const names = useContext(Ctx), name = useName(), n = c.of.reduce((a, k) => a + (names.l[k]?.n ?? 0), 0);
  if (!n) return <span className="x-none">–</span>;
  const [i, j] = c.at ?? [Math.max(0, c.of.findIndex(k => names.l[k]?.n)), 0], from = c.of[i], [say, to, past] = names.l[from].rows[j], more = n > 1 && <AllLinks of={c.of} n={n - 1} />;
  if (!open || c.own) return <span className="x-one"><Tie say={say} i={name(to)} past={!!past} />{more}</span>;
  return <span className="x-open-link"><span className="x-one"><Chip i={name(from)} />{more}</span><Leg say={say} i={name(to)} past={!!past} /></span>;
}

/** An item, with what a fact says about it in front where there is one. */
function Marked({ k, fx }: { k: string; fx?: [string, MarkName, Group] }) { const n = useName()(k); return fx ? <Fx tone={fx[2]} mark={fx[1]} word={fx[0]}><Named n={n} /></Fx> : <Chip i={n} />; }

function Body({ c, open, first }: { c: Cell; open: boolean; first: ReactNode }) {
  const name = useName();
  switch (c.t) {
    case 'text': return <>{first ?? (c.v ? <span className={cx('x-text', !c.soft && 'plain')}>{c.v}</span> : <span className="x-none">–</span>)}{open && c.more?.map(m => <span className="x-sub" key={m}>{m}</span>)}{open && (c.day || c.src) && <Foot day={c.day} read={!!c.read} src={c.src}>{c.from && <AllSources of={c.from} />}</Foot>}</>;
    case 'name': return <>{first}{open && c.about && <span className="x-sub in">{c.about}</span>}{open && c.src && <span className="in"><Foot src={c.src} /></span>}</>;
    case 'fx': return <Effects v={c.v} open={open} />;
    case 'chips': return !c.v.length ? <span className="x-none">–</span> : open ? <span className="x-stack">{c.v.map(k => <Marked key={k} k={k} fx={c.fx?.[k]} />)}</span> : <span className="x-one"><Marked k={c.v[0]} fx={c.fx?.[c.v[0]]} />{c.v.length > 1 && <span className="x-chip soft count">+{c.v.length - 1}</span>}</span>;
    case 'links': return <Links c={c} open={open} />;
    case 'tie': return open ? <span className="x-stack">{c.v.map(([say, past]) => <Tie key={say} say={say} i={name(c.k)} past={!!past} />)}</span> : <span className="x-one"><Tie say={c.v[0][0]} i={name(c.k)} past={!!c.v[0][1]} />{c.v.length > 1 && <span className="x-chip soft count">+{c.v.length - 1}</span>}</span>;
    case 'words': { const all = c.v.map(([word, mark, tone]) => <Fx key={word} tone={tone} mark={mark} word={word} />); return open ? <span className="x-stack">{all}</span> : <span className="x-one">{all[0]}{all.length > 1 && <span className="x-chip soft count">+{all.length - 1}</span>}</span>; }
    case 'badge': return <><Fx tone={c.tone} mark={c.mark} word={c.v}>{c.k && <Named n={name(c.k)} />}</Fx>{open && c.more && <span className="x-sub">{c.more}</span>}</>;
    case 'mark': return <span className="x-mark"><Tile n={c.mark} tone={c.tone} />{c.n}</span>;
    case 'found': return !open || !c.all.length ? <span className="x-text">{c.v}</span> : <>{c.all.map(f => <span className="x-found" key={f.v}>{f.v}{f.src && <Foot src={f.src} />}</span>)}</>;
    case 'num': return <span className="x-num">{c.v}</span>;
  }
}

/** A table whose rows open one at a time. Pressing an open row, or another one, closes it. */
export function Rows({ cols, rows, names, heads = true, label }: { cols: Col[]; rows: RowOf[]; names: Names; heads?: boolean; label: string }) {
  const [at, set] = useState<string | null>(null), grid = { '--cols': cols.map(c => `minmax(0, ${c.w}fr)`).join(' ') } as CSSProperties;
  return (
    <Ctx value={names}>
      <div className="x-table" role="table" aria-label={label} style={grid}>
        {heads && <div className="x-cols" role="row">{cols.map(c => <span key={c.name} role="columnheader" className={cx(c.right && 'r')}>{c.name}</span>)}</div>}
        {rows.map(r => {
          const open = at === r.id, main = r.cells[0], opens = <Press className={cx('x-press', main.t)} nativeButton={false} render={<span />} aria-expanded={open} onClick={() => set(open ? null : r.id)}>{main.t === 'name' ? <><Ico n={names.i[main.k][0]} /><b>{names.i[main.k][1]}</b>{main.tag && <i>{main.tag}</i>}</> : main.t === 'text' ? main.v : null}</Press>;
          return (
            <div key={r.id} role="row" className={cx('x-tr', open && 'open')}>
              {r.cells.map((c, n) => <div key={n} role="cell" className={cx('x-td', `c-${c.t}`, cols[n].right && 'r', cols[n].late && 'late')} data-l={cols[n].name}><Body c={c} open={open} first={n ? undefined : opens} /></div>)}
              {open && r.href && <Link className="x-go" href={r.href}>Explore<Ico n="right" /></Link>}
            </div>
          );
        })}
      </div>
    </Ctx>
  );
}
