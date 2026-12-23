'use client';
import { Fragment, useMemo, useState, type ReactNode } from 'react';
import { toCSV } from '@/lib/format';
import { Button, Press } from './controls';
import { HeadRow, Row, Table } from './Table';
import { Icon } from './ui';

export interface Col<T> {
  key: string; label: string; render: (r: T) => ReactNode;
  /** Sort value; also the CSV value unless `csv` is given. Omit for an unsortable column. */
  val?: (r: T) => string | number | null; csv?: (r: T) => string | number | null; num?: boolean; cls?: string;
}

export function DataTable<T>({ rows, cols, id, rowKey, sort, desc = false, size = 40, name, empty, detail, group, groups }: {
  rows: T[]; cols: Col<T>[]; id?: string; rowKey: (r: T) => string; sort?: string; desc?: boolean; size?: number; name?: string; empty?: string;
  /** What an open row shows under it, when its own cells do not hold everything. */
  detail?: (r: T) => ReactNode;
  /** A heading over the rows of each group, in the order of `groups`. */
  group?: (r: T) => string; groups?: string[];
}) {
  const [s, setS] = useState({ key: sort ?? '', desc });
  const [page, setPage] = useState(0);
  const wide = cols.length + 1;
  const sorted = useMemo(() => {
    const c = cols.find(x => x.key === s.key), v = c?.val;
    const place = (r: T) => { const i = groups?.indexOf(group!(r)) ?? 0; return i < 0 ? 999 : i; };
    if (!v && !group) return rows;
    return [...rows].sort((a, b) => {
      const apart = group ? place(a) - place(b) || group(a).localeCompare(group(b)) : 0;
      if (apart || !v) return apart;
      const x = v(a), y = v(b);
      if (x == null || x === '') return y == null || y === '' ? 0 : 1;
      if (y == null || y === '') return -1;
      const d = typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y));
      return s.desc ? -d : d;
    });
    // columns are declared inline by callers; only the sort choice and rows matter
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, s, !!group]);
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
      <Table>
          <thead><HeadRow>{cols.map(c => (
            <th key={c.key} className={c.num ? 'r' : ''} aria-sort={s.key === c.key ? (s.desc ? 'descending' : 'ascending') : undefined}>
              {c.val ? <Press onClick={() => { setS({ key: c.key, desc: s.key === c.key ? !s.desc : !!c.num }); setPage(0); }}>{c.label}{s.key === c.key ? (s.desc ? ' ↓' : ' ↑') : ''}</Press> : c.label}
            </th>))}</HeadRow></thead>
          <tbody>
            {slice.map((r, i) => {
              const k = rowKey(r), g = group?.(r);
              return (
                <Fragment key={k}>
                  {group && (!i || group(slice[i - 1]) !== g) && <tr className="row-group"><th colSpan={wide} scope="colgroup">{g || 'No step on file'} ({sorted.filter(x => group(x) === g).length})</th></tr>}
                  <Row detail={detail?.(r)} wide={wide}>{cols.map(c => <td key={c.key} data-l={c.num ? c.label : undefined} className={`${c.num ? 'r num' : ''} ${c.cls ?? ''}`}>{c.render(r)}</td>)}</Row>
                </Fragment>);
            })}
            {!slice.length && <tr><td colSpan={wide}><div className="empty">{empty ?? 'Nothing matches these filters. Clear one to see more.'}</div></td></tr>}
          </tbody>
      </Table>
      {(pages > 1 || name) && (
        <div className="pager">
          <span>{sorted.length ? `${at * size + 1}–${Math.min(sorted.length, (at + 1) * size)} of ${sorted.length}` : 'No rows'}</span>
          <div>
            {name && <Button kind="ghost" onClick={download}><Icon name="down" />CSV</Button>}
            {pages > 1 && <><Button disabled={at === 0} onClick={() => setPage(at - 1)}>Previous</Button><Button disabled={at >= pages - 1} onClick={() => setPage(at + 1)}>Next</Button></>}
          </div>
        </div>
      )}
    </div>
  );
}
