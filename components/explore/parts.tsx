/** The pieces every research page is made of. They only draw what they are given, so the server and the browser can both use them. */
import Link from 'next/link';
import type { CSSProperties, ReactNode } from 'react';
import { ICONS, MARKS, VIEW_ICONS, type IconName, type MarkName } from '@/lib/explore/icons';
import type { Group } from '@/lib/explore/model';

export const cx = (...names: (string | false | null | undefined)[]) => names.filter(Boolean).join(' ');

/* ---------- Icons ---------- */
const small = new Set(['open', 'late', 'wrong', 'changed']);
/** Every icon once per page. A name in a badge then only points at it. */
export function Sprite() {
  const one = (id: string, box: string, [width, round, d]: readonly [number, boolean, string]) => <symbol key={id} id={id} viewBox={box}><path d={d} strokeWidth={width} {...(round && { strokeLinecap: 'round', strokeLinejoin: 'round' })} /></symbol>;
  return (
    <svg className="x-sprite" aria-hidden="true">
      {Object.entries(ICONS).map(([k, v]) => one(`i-${k}`, '0 0 16 16', v))}
      {Object.entries(MARKS).map(([k, v]) => one(`m-${k}`, small.has(k) ? '5 5 12 12' : '4 4 14 14', v))}
      {Object.entries(VIEW_ICONS).map(([k, v]) => one(`v-${k}`, '8 8 20 20', v))}
    </svg>
  );
}
export const Ico = ({ n, className }: { n: IconName | MarkName | keyof typeof VIEW_ICONS; className?: string }) => <svg className={cx('x-i', className)} aria-hidden="true"><use href={`#${n in ICONS ? 'i' : n in MARKS ? 'm' : 'v'}-${n}`} /></svg>;
/** The coloured square in front of a heading. Without a tone it is a plain icon in the same place. */
export const Tile = ({ n, tone }: { n: IconName | MarkName; tone?: Group | 'link' }) => <span className={cx('x-tile', tone ? `t-${tone}` : 'plain')}><Ico n={n} /></span>;

/* ---------- Badges and links ---------- */
export interface Name { icon: IconName; name: string; href?: string }
/** An item as a badge. A solid border: the item itself. A dashed border: where a link leads. */
export function Chip({ i, dash, soft }: { i: Name; dash?: boolean; /** Quieter, where the badge says where something belongs. */ soft?: boolean }) {
  const cls = cx('x-chip', dash && 'dash', soft && 'soft'), inner = <><Ico n={i.icon} /><span>{i.name}</span></>;
  return i.href ? <Link className={cls} href={i.href} prefetch={false}>{inner}</Link> : <span className={cls}>{inner}</span>;
}
/** One link: what connects them in gray, a short line, and where it leads. */
export const Tie = ({ say, i, past, from }: { say: string; i: Name; past?: boolean; /** It stands behind the badge it starts from, so the line starts there. */ from?: boolean }) => <span className={cx('x-tie', past && 'past', from && 'from')}><span className="x-say">{say}</span><Chip dash i={i} /></span>;
/** The same line under a name, hanging from its icon. */
export const Leg = ({ say, i, past, children }: { say: string; i: Name; past?: boolean; children?: ReactNode }) => <span className="x-leg"><Tie say={say} i={i} past={past} />{children}</span>;

/** What a fact does and to what, in one badge. */
export function Fx({ tone, mark, word, children }: { tone: Group; mark: MarkName; word: string; children?: ReactNode }) {
  return <span className="x-fx"><span className={`x-fx-w t-${tone}`}><Ico n={mark} />{word}</span>{children && <span className="x-fx-i">{children}</span>}</span>;
}

/* ---------- Panels ---------- */
/** Panels side by side in one frame. `cols` are the widths, in shares. */
export const Row = ({ cols, children, className }: { cols: number[]; children: ReactNode; className?: string }) => <div className={cx('x-row', `n${cols.length}`, className)} style={{ gridTemplateColumns: cols.map(c => `minmax(0, ${c}fr)`).join(' ') }}>{children}</div>;
export const Strip = () => <div className="x-strip" aria-hidden="true" />;
/** Takes the room that is left in a column, so no part of the grid is ever just empty. */
export const Fill = () => <div className="x-fill" aria-hidden="true" />;

export function Head({ mark, tone, title, note, right, href, open, top }: { mark: IconName | MarkName; tone?: Group | 'link'; title: string; note?: string; right?: ReactNode; /** Where the rest is. */ href?: string; /** The whole panel is one item, and opens it. */ open?: string; /** The heading of the page itself. */ top?: boolean }) {
  const H = top ? 'h1' : 'h2';
  return (
    <div className={cx('x-ph', note && 'two')}>
      <Tile n={mark} tone={tone} /><H>{open ? <Link href={open} prefetch={false}>{title}</Link> : title}</H>
      {right !== undefined && (href ? <Link className="x-more" href={href} scroll={false}>{right}</Link> : <span className="x-more">{right}</span>)}
      {note && <p>{note}</p>}
    </div>
  );
}
export const Panel = ({ children, fill = true, className, id }: { children: ReactNode; fill?: boolean; className?: string; id?: string }) => <section className={cx('x-panel', className)} id={id}>{children}{fill && <Fill />}</section>;

/** A name on one line, and one thing about it on the right. */
export const Line = ({ icon, name, right, href }: { icon: IconName; name: string; right?: ReactNode; href: string }) => <li className="x-line"><Ico n={icon} /><Link href={href} prefetch={false}>{name}</Link>{right !== undefined && <span className="x-r">{right}</span>}</li>;
export const Lines = ({ children }: { children: ReactNode }) => <ul className="x-lines">{children}</ul>;

/** An item with what is known about it and how it is linked to the page it is on. */
export function Card({ icon, name, about, href, legs, date, big, foot, lines = about ? 3 : 2 }: { icon: IconName; name: string; about?: string; href: string; legs?: { say: string; i: Name; past?: boolean }[]; date?: string; /** Larger, for a panel that holds nothing else. */ big?: boolean; foot?: ReactNode; /** Rows it has room for, so that neighbours line up. */ lines?: 2 | 3 }) {
  if (big) return <div className="x-card big"><Ico n={icon} /><Link className="x-n" href={href} prefetch={false}>{name}</Link><p>{about}</p>{foot && <span className="x-foot">{foot}</span>}</div>;
  return (
    <li className={cx('x-card', lines === 3 && 'three')}>
      <Ico n={icon} /><Link className="x-n" href={href} prefetch={false}>{name}</Link>
      {lines === 3 && <p>{about}</p>}
      {date && <p>{date}</p>}
      {legs?.map((l, n) => <Leg key={n} {...l} i={{ icon: l.i.icon, name: l.i.name }} />)}
    </li>
  );
}
export const Cards = ({ cols = 1, children }: { cols?: number; children: ReactNode }) => <ul className={cx('x-cards', cols > 1 && `n${cols}`)}>{children}</ul>;

/** The day, and the page it was read on. A mark in front of the day says that it is the day we read it. */
export const Foot = ({ day, read, src, children }: { day?: string; read?: boolean; src?: { url: string; host: string } | null; children?: ReactNode }) => (
  <span className="x-foot">
    {day && <span className="x-day">{read && <Ico n="check" />}{day}{read && <span className="sr"> (the day we read it)</span>}</span>}
    {children}
    {src && <a className="x-src" href={src.url} target="_blank" rel="noopener noreferrer">{src.host}<Ico n="out" /></a>}
  </span>
);

/** One stroke per link, in the colour of its group. With more than 75 a stroke stands for more than one, and every group keeps at least one. */
export function Ticks({ groups, plain }: { groups: { tone: Group | 'plain'; n: number }[]; /** All in one gray, as long as there are links. */ plain?: boolean }) {
  const n = groups.reduce((sum, g) => sum + g.n, 0), most = 75;
  if (plain) return <span className="x-ticks plain" style={{ '--n': n } as CSSProperties} aria-hidden="true" />;
  return <span className="x-ticks" aria-hidden="true">{groups.flatMap(g => Array.from({ length: n > most ? Math.max(1, Math.round((g.n * most) / n)) : g.n }, (_, i) => <i key={g.tone + i} className={`t-${g.tone}`} />))}</span>;
}
/** Parts of a whole as one bar, each with its colour, its number and its word. */
export const Bar = ({ parts }: { parts: { tone: Group | 'plain'; n: number; word: string }[] }) => (
  <span className="x-bar" role="img" aria-label={parts.map(p => `${p.n} ${p.word}`).join(', ')}>{parts.filter(p => p.n).map(p => <i key={p.word} className={`t-${p.tone}`} style={{ flexGrow: p.n }} />)}</span>
);
/** Steps that were passed, out of all. */
export const Steps = ({ n, of, tone, no }: { n: number; of: number; tone: Group; /** The colour of the others. */ no?: Group }) => <span className="x-steps" role="img" aria-label={`${n} of ${of}`}>{Array.from({ length: of }, (_, i) => <i key={i} className={i < n ? `t-${tone}` : no && `t-${no}`} />)}</span>;
