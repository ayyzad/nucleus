'use client';
import { useMemo, useState, type ReactNode } from 'react';
import { toCSV } from '@/lib/format';
import { Icon } from './ui';

export interface Col<T> {
  key: string; label: string; render: (r: T) => ReactNode;
  /** Sort value; also the CSV value unless `csv` is given. Omit for an unsortable column. */
  val?: (r: T) => string | number | null; csv?: (r: T) => string | number | null; num?: boolean; cls?: string;
}

export function DataTable<T>({ rows, cols, id, rowKey, sort, desc = false, size = 40, name, empty }: {
  rows: T[]; cols: Col<T>[]; id?: string; rowKey: (r: T) => string; sort?: string; desc?: boolean; size?: number; name?: string; empty?: string;
}) {
  const [s, setS] = useState({ key: sort ?? '', desc });
  const [page, setPage] = useState(0);
  const sorted = useMemo(() => {
    const c = cols.find(x => x.key === s.key);
    if (!c?.val) return rows;
    const v = c.val;
    return [...rows].sort((a, b) => {
      const x = v(a), y = v(b);
      if (x == null || x === '') return y == null || y === '' ? 0 : 1;
      if (y == null || y === '') return -1;
      const d = typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y));
      return s.desc ? -d : d;
    });
    // columns are declared inline by callers; only the sort choice and rows matter
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, s]);
  const pages = Math.max(1, Math.ceil(sorted.length / size));
  const at = Math.min(page, pages - 1);
  const slice = sorted.slice(at * size, (at + 1) * size);

  const download = () => {
    const use = cols.filter(c => c.csv || c.val);
    const blob = new Blob([toCSV(use.map(c => c.label), sorted.map(r => use.map(c => (c.csv ?? c.val!)(r))))], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = `${name}.csv`; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };

  return (
    <div id={id}>
      <div className="tw cards">
        <table>
          <thead><tr>{cols.map(c => (
            <th key={c.key} className={c.num ? 'r' : ''} aria-sort={s.key === c.key ? (s.desc ? 'descending' : 'ascending') : undefined}>
              {c.val ? <button onClick={() => { setS({ key: c.key, desc: s.key === c.key ? !s.desc : !!c.num }); setPage(0); }}>{c.label}{s.key === c.key ? (s.desc ? ' ↓' : ' ↑') : ''}</button> : c.label}
            </th>))}</tr></thead>
          <tbody>
            {slice.map(r => <tr key={rowKey(r)}>{cols.map(c => <td key={c.key} data-l={c.num ? c.label : undefined} className={`${c.num ? 'r num' : ''} ${c.cls ?? ''}`}>{c.render(r)}</td>)}</tr>)}
            {!slice.length && <tr><td colSpan={cols.length}><div className="empty">{empty ?? 'Nothing matches these filters. Clear one to see more.'}</div></td></tr>}
          </tbody>
        </table>
      </div>
      {(pages > 1 || name) && (
        <div className="pager">
          <span>{sorted.length ? `${at * size + 1}–${Math.min(sorted.length, (at + 1) * size)} of ${sorted.length}` : 'No rows'}</span>
          <div>
            {name && <button className="btn ghost" onClick={download}><Icon name="down" />CSV</button>}
            {pages > 1 && <><button className="btn" disabled={at === 0} onClick={() => setPage(at - 1)}>Previous</button><button className="btn" disabled={at >= pages - 1} onClick={() => setPage(at + 1)}>Next</button></>}
          </div>
        </div>
      )}
    </div>
  );
}

/** Labelled <select>; an empty value means "all". */
export function Pick({ label, value, onChange, options }: { label: string; value: string; onChange: (v: string) => void; options: (string | [string, string])[] }) {
  return (
    <select className="inp" aria-label={label} value={value} onChange={e => onChange(e.target.value)}>
      <option value="">{label}</option>
      {options.map(o => { const [v, l] = Array.isArray(o) ? o : [o, o]; return <option key={v} value={v}>{l}</option>; })}
    </select>
  );
}
