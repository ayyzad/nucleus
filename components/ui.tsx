'use client';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { human, toneOf } from '@/lib/format';
import { KIND_LABEL } from '@/lib/kinds';
import type { Kind, SrcLite } from '@/lib/types';
import { useInd } from './ctx';


export const KindMark = ({ kind }: { kind: Kind }) => <span className={`k k-${kind}`} role="img" aria-label={KIND_LABEL[kind]} title={KIND_LABEL[kind]} />;

/** A coated particle in cross-section. Marks everything in the industry's focus. */
export function FocusMark({ label }: { label?: string }) {
  const { focus } = useInd();
  const text = label ?? `${focus?.name} chain`;
  return (
    <svg className="fm" viewBox="0 0 12 12" role="img" aria-label={text}>
      <title>{text}</title>
      <circle cx="6" cy="6" r="5" fill="none" stroke="currentColor" strokeWidth="1.4" /><circle cx="6" cy="6" r="2.1" fill="currentColor" />
    </svg>
  );
}

export interface EntLite { id: string; name: string; kind: Kind; ticker: string | null; focus: boolean }

export function Ent({ id, name, kind, ticker, focus, fwd, mark = true }: EntLite & { fwd?: boolean; mark?: boolean }) {
  const { base } = useInd();
  return (
    <Link className={`ent${fwd ? ' fwd' : ''}`} href={`${base}/entities/${id}`} prefetch={false}>
      {mark && <KindMark kind={kind} />}<span className="nm" title={name}>{name}</span>
      {ticker && <span className="tick">{ticker}</span>}{focus && <FocusMark />}
    </Link>
  );
}

export function Badge({ v }: { v: string | null | undefined }) {
  if (!v || v === 'unknown' || v === 'not_applicable') return <span className="none">{v === 'unknown' ? 'Not stated' : '–'}</span>;
  const t = toneOf(v);
  return <span className={`badge ${t ? `b-${t}` : ''}`}>{human(v)}</span>;
}

export function Srcs({ items, max = 4 }: { items: SrcLite[]; max?: number }) {
  if (!items.length) return <span className="none">No source</span>;
  return (
    <span style={{ whiteSpace: 'nowrap' }}>
      {items.slice(0, max).map(s => s.url
        ? <a key={s.id} className="src" href={s.url} target="_blank" rel="noopener noreferrer" title={[s.title, s.publisher].filter(Boolean).join(' · ')}>{s.id.replace(/^web:/, '#')}</a>
        : <span key={s.id} className="src">{s.id}</span>)}
      {items.length > max && <span className="src">+{items.length - max}</span>}
    </span>
  );
}

export const Stat = ({ v, l }: { v: ReactNode; l: ReactNode }) => <div className="cell stat"><div className="v num">{v}</div><div className="l">{l}</div></div>;

const PATHS: Record<string, string> = {
  search: 'M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13zM20 20l-4.8-4.8', menu: 'M4 7h16M4 12h16M4 17h16', close: 'M6 6l12 12M18 6 6 18',
  star: 'm12 4 2.4 5.2 5.6.6-4.2 3.8 1.2 5.6L12 16.4l-5 2.8 1.2-5.6L4 9.8l5.6-.6z', theme: 'M20 13.5A8 8 0 1 1 10.5 4a6.5 6.5 0 0 0 9.5 9.5z',
  down: 'M12 4v11m0 0 4-4m-4 4-4-4M5 20h14', filter: 'M4 6h16M7 12h10M10 18h4', expand: 'M14 4h6v6M10 20H4v-6M20 4l-7 7M4 20l7-7',
};
export const Icon = ({ name }: { name: keyof typeof PATHS | string }) => <svg className="ic" viewBox="0 0 24 24" aria-hidden="true"><path d={PATHS[name]} /></svg>;
