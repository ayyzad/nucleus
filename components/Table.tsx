'use client';
/**
 * Every table on the site. A row is one line, cut short where it does not fit; a click opens it and shows the rest.
 * The arrow is there only when something is cut or left out. How a closed and an open row look is in app/styles/tables.css.
 * tests/controls.test.ts fails on a raw <table>, or a <tr> that is not a heading over a group.
 */
import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState, type ComponentProps, type ReactNode } from 'react';
import { Press } from './controls';
import { Icon } from './ui';

/** Goes up when the table changes size, so its rows look again at what fits. */
const Size = createContext(0);
const useBefore = typeof window === 'undefined' ? useEffect : useLayoutEffect;

export function Table({ look, scroll, children, before }: { /** A class for the table itself. */ look?: string; /** On a phone it scrolls sideways. Without this each row becomes a block, and a cell can say what it holds with data-l. */ scroll?: boolean; children: ReactNode; /** Over the table, inside its border. */ before?: ReactNode }) {
  const box = useRef<HTMLDivElement>(null), [size, setSize] = useState(0);
  useEffect(() => {
    const o = new ResizeObserver(() => setSize(n => n + 1));
    o.observe(box.current!);
    return () => o.disconnect();
  }, []);
  return <div ref={box} className={scroll ? 'tw' : 'tw cards'}>{before}<Size value={size}><table className={look}>{children}</table></Size></div>;
}

/** The row of headings, with one more over the arrows. */
export const HeadRow = ({ children }: { children: ReactNode }) => <tr>{children}<th className="opener"><span className="sr">Open the row</span></th></tr>;

/** What a closed row leaves out altogether: second lines, all but the first of a list, sources past the first few. */
const LEFT_OUT = 'td div.xs, .many-n, .rest';
const cut = (e: Element) => e.scrollWidth > e.clientWidth + 1;

export function Row({ detail, wide, className, id, children, ...rest }: { /** More to show under the row once it is open. */ detail?: ReactNode; /** How many columns that spans. */ wide?: number } & ComponentProps<'tr'>) {
  const row = useRef<HTMLTableRowElement>(null), size = useContext(Size);
  const [on, setOn] = useState(false), [more, setMore] = useState(false), [name, setName] = useState('');
  useBefore(() => {
    const r = row.current!;
    if (on || !r.offsetParent) return;
    setMore(!!r.querySelector(LEFT_OUT) || [...r.cells].some(cut) || [...r.querySelectorAll('.nm, .step, .many > *')].some(cut));
    setName((r.querySelector('.nm, b, a')?.textContent ?? r.cells[0]?.textContent ?? '').trim());
  }, [size, on, children]);
  // a link to #id opens the row it names
  useEffect(() => {
    if (!id) return;
    const look = () => { if (decodeURIComponent(location.hash.slice(1)) === id) setOn(true); };
    look(); window.addEventListener('hashchange', look);
    return () => window.removeEventListener('hashchange', look);
  }, [id]);
  const opens = !!detail || more || on;
  return (
    <>
      <tr ref={row} id={id} className={['row', opens && 'opens', on && 'on', className].filter(Boolean).join(' ')} {...rest}
        onClick={opens ? e => { if (!(e.target as Element).closest('a, button') && !getSelection()?.toString()) setOn(!on); } : undefined}>
        {children}
        <td className="opener">{opens && <Press aria-expanded={on} aria-label={`All of ${name || 'this row'}`} onClick={() => setOn(!on)}><Icon name="more" /></Press>}</td>
      </tr>
      {on && detail && <tr className="row-more"><td colSpan={wide}>{detail}</td></tr>}
    </>
  );
}
