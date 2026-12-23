/**
 * The page's layout, in one place: a page is a Head, then Sections; a Section holds a Grid of Cells, a table or a graph.
 * Distances live in app/styles on one scale (--sp-1 to --sp-7), set by the parent, so none of these takes a margin.
 */
import { Children, type ComponentProps, type ReactNode } from 'react';

const cx = (...names: (string | false | undefined)[]) => names.filter(Boolean).join(' ');

export const Head = ({ title, children, side, crumb }: { title: ReactNode; children?: ReactNode; side?: ReactNode; crumb?: ReactNode }) => (
  <header className="head"><div>{crumb && <div className="crumb">{crumb}</div>}<h1>{title}</h1>{children && <p>{children}</p>}</div>{side && <Bar>{side}</Bar>}</header>
);

export const Section = ({ title, note, children, id, action }: { title: ReactNode; note?: ReactNode; children: ReactNode; id?: string; action?: ReactNode }) => (
  <section id={id}><div className="section-h"><h2>{title}</h2>{action}{note && <p>{note}</p>}</div>{children}</section>
);

const COLS = { 2: 'c2', 3: 'c3', 4: 'c4', '2-1': 'c-2-1', '3-2': 'c-3-2', stats: 'stats', topics: 'topics', chain: 'chain', hero: 'hero' };
type Box = 'div' | 'section' | 'article';

/** Ruled boxes that share their borders. Without `cols` they stack. */
export const Grid = ({ cols, as: As = 'div', className, ...rest }: { cols?: keyof typeof COLS; as?: Box } & ComponentProps<'div'>) => <As className={cx('cells', cols && COLS[cols], className)} {...rest} />;

/** One box in a Grid. `flush` lets a list or table run to the edges; its heading and notes keep the inset. */
export const Cell = ({ title, note, action, flush, as: As = 'div', className, children, ...rest }: { title?: ReactNode; note?: ReactNode; action?: ReactNode; flush?: boolean; as?: Box } & Omit<ComponentProps<'div'>, 'title'>) => (
  <As className={cx('cell', flush && 'flush', className)} {...rest}>{title && <div className="cell-h"><h2>{title}</h2>{action}{note && <p>{note}</p>}</div>}{children}</As>
);

/** A row of controls: filters, buttons, a count at the end. */
export const Bar = ({ className, ...rest }: ComponentProps<'div'>) => <div className={cx('filters', className)} {...rest} />;

/** Two panels side by side with space between, not a rule. They stack when the page is narrow. */
export const Split = ({ children }: { children: ReactNode }) => <section className="panels">{children}</section>;

/** Blocks one under another at the inner distance, where there is no Section or Cell around them. */
export const Stack = ({ className, ...rest }: ComponentProps<'div'>) => <div className={cx('stack-y', className)} {...rest} />;

/** Several things in one table cell. A closed row shows the first and how many follow. */
export const Many = ({ children }: { children: ReactNode }) => { const n = Children.toArray(children).length; return <div className="stack many">{children}{n > 1 && <span className="many-n xs muted num">+{n - 1}</span>}</div>; };
