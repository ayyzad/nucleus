'use client';
import Link from 'next/link';
import { fmtDate, human } from '@/lib/format';
import type { EventRow } from '@/lib/types';
import { useInd } from './ctx';
import { NoteBox, Star, useWatch } from './store';
import type { EntityRow } from './tables';
import { Badge, Ent } from './ui';

export function WatchView({ rows, events }: { rows: EntityRow[]; events: EventRow[] }) {
  const { base } = useInd();
  const { watch } = useWatch();
  // notes are kept even after an entity is unstarred
  const mine = rows.filter(r => watch.ids.includes(r.ent.id) || watch.notes[r.ent.id]);
  const dates = events.filter(e => watch.ids.includes(e.entity));
  if (!mine.length) return <div className="cells"><div className="cell empty"><p>Nothing here yet. Star a company, investor, person or plant anywhere on the site and it appears here with its next dates and your notes.</p><p style={{ marginTop: 14 }}><Link className="btn" href={`${base}/companies`}>Browse companies</Link></p></div></div>;
  return (
    <div className="cells c-2-1">
      <div className="cell flush"><ul>{mine.map(r => (
        <li key={r.ent.id} style={{ padding: '16px 20px', borderTop: '1px solid var(--line)' }}>
          <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}><Star id={r.ent.id} name={r.ent.name} /><Ent {...r.ent} /><span className="muted small">{human(r.type)}, {r.lane}</span><span style={{ marginLeft: 'auto' }}><Badge v={r.op} /></span></div>
          {r.desc && <p className="muted small" style={{ margin: '6px 0 10px' }}>{r.desc}</p>}<NoteBox id={r.ent.id} />
        </li>))}</ul></div>
      <div className="cell flush"><div className="cell-h"><h2>Dates ahead for these</h2></div>
        {dates.length ? <ul className="rows">{dates.map(e => <li className="ev" key={e.id}><span className="d num up">{fmtDate(e.start, e.precision)}</span><div><Ent id={e.entity} name={e.entityName} kind={e.kind} ticker={e.ticker} focus={e.focus} mark={false} /><p>{e.label}</p></div></li>)}</ul> : <p className="empty">None dated.</p>}</div>
    </div>
  );
}
