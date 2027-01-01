'use client';
import type { ReactNode } from 'react';
import { human, toneOf } from '@/lib/format';
import { iconId } from '@/lib/explore/icons';
import { KIND_ICON, KIND_LABEL } from '@/lib/kinds';
import type { Kind, SrcLite } from '@/lib/types';
import { Tip } from './controls';
import { useInd } from './ctx';
import { Cell } from './layout';


/** The icon of each kind, the same as on the research pages. A company nobody can buy a share of is fainter than a listed one. */
export const KindMark = ({ kind }: { kind: Kind }) => <svg className={`k k-${kind}`} role="img" aria-label={KIND_LABEL[kind]}><use href={`#${iconId(KIND_ICON[kind])}`} /></svg>;

/** A coated particle in cross-section. Marks everything in the industry's focus. */
export function FocusMark({ label }: { label?: string }) {
  const { focus } = useInd();
  const text = label ?? `${focus?.name} chain`;
  return (
    <svg className="fm" viewBox="0 0 12 12" role="img" aria-label={text}>
      <circle cx="6" cy="6" r="5" fill="none" stroke="currentColor" strokeWidth="1.4" /><circle cx="6" cy="6" r="2.1" fill="currentColor" />
    </svg>
  );
}

export interface EntLite { id: string; name: string; kind: Kind; ticker: string | null; focus: boolean }

export function Ent({ id, name, kind, ticker, focus, fwd, mark = true }: EntLite & { fwd?: boolean; mark?: boolean }) {
  const { base, focus: theme } = useInd();
  return (
    <Tip className={`ent${fwd ? ' fwd' : ''}`} href={`${base}/entities/${id}`} text={<><b>{name}</b><br />{[KIND_LABEL[kind], focus && `${theme?.name} chain`, fwd && 'not yet confirmed'].filter(Boolean).join(', ')}</>}>
      {mark && <KindMark kind={kind} />}<span className="nm">{name}</span>
      {ticker && <span className="tick">{ticker}</span>}{focus && <FocusMark />}
    </Tip>
  );
}

export function Badge({ v }: { v: string | null | undefined }) {
  if (!v || v === 'unknown' || v === 'not_applicable') return <span className="none">{v === 'unknown' ? 'Not stated' : '–'}</span>;
  const t = toneOf(v);
  return <span className={`badge ${t ? `b-${t}` : ''}`}>{human(v)}</span>;
}

/** The first few, then how many more. In a table the rest show once the row is open. */
export function Srcs({ items, max = 4 }: { items: SrcLite[]; max?: number }) {
  if (!items.length) return <span className="none">–</span>;
  const one = (s: SrcLite) => (s.url ? <Tip key={s.id} className="src" link={s.url} text={[s.title, s.publisher].filter(Boolean).join(' · ')}>{s.id.replace(/^web:/, '#')}</Tip> : <span key={s.id} className="src">{s.id}</span>);
  return <span className="src-l">{items.slice(0, max).map(one)}{items.length > max && <><span className="src src-n">+{items.length - max}</span><span className="rest">{items.slice(max).map(one)}</span></>}</span>;
}

/** `when` says which period the figure covers. */
export const Stat = ({ v, l, when }: { v: ReactNode; l: ReactNode; when?: ReactNode }) => <Cell className="stat"><div className="v num">{v}</div><div className="l">{l}</div>{when && <div className="when">{when}</div>}</Cell>;

const PATHS: Record<string, string> = {
  search: 'M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13zM20 20l-4.8-4.8', menu: 'M4 7h16M4 12h16M4 17h16', close: 'M6 6l12 12M18 6 6 18',
  star: 'm12 4 2.4 5.2 5.6.6-4.2 3.8 1.2 5.6L12 16.4l-5 2.8 1.2-5.6L4 9.8l5.6-.6z', theme: 'M20 13.5A8 8 0 1 1 10.5 4a6.5 6.5 0 0 0 9.5 9.5z',
  plus: 'M12 5v14M5 12h14', minus: 'M5 12h14', more: 'm6 9 6 6 6-6', back: 'm14 6-6 6 6 6', down: 'M12 4v11m0 0 4-4m-4 4-4-4M5 20h14', filter: 'M4 6h16M7 12h10M10 18h4', panel: 'M4 5h16v14H4zM9.5 5v14', expand: 'M14 4h6v6M10 20H4v-6M20 4l-7 7M4 20l7-7',
};
export const Icon = ({ name }: { name: keyof typeof PATHS | string }) => <svg className="ic" viewBox="0 0 24 24" aria-hidden="true"><path d={PATHS[name]} /></svg>;
