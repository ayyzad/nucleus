'use client';
import Link from 'next/link';
import { fmtDate, human } from '@/lib/format';
import type { EventRow } from '@/lib/types';
import { useInd } from './ctx';
import { Star, useWatch } from './store';
import type { EntityRow } from './tables';
import { Badge, Ent } from './ui';
import { Cell, Grid } from './layout';

export function WatchView({ rows, events }: { rows: EntityRow[]; events: EventRow[] }) {
  const { base } = useInd();
  const { watch } = useWatch();
  const mine = rows.filter(r => watch.ids.includes(r.ent.id));
  const dates = events.filter(e => watch.ids.includes(e.entity));
  if (!mine.length) return <Grid><Cell className="empty"><p>Nothing here yet. Star a company, investor, person or plant anywhere on the site and it appears here with its next dates.</p><p><Link className="btn" href={`${base}/companies`}>Browse companies</Link></p></Cell></Grid>;
  return (
    <Grid cols="2-1">
      <Cell flush><ul className="rows">{mine.map(r => (
        <li key={r.ent.id}>
          <div className="line"><Star id={r.ent.id} name={r.ent.name} /><Ent {...r.ent} /><span className="muted small">{human(r.type)}, {r.lane}</span><span className="end"><Badge v={r.op} /></span></div>
          {r.desc && <p className="muted small">{r.desc}</p>}
        </li>))}</ul></Cell>
      <Cell flush title="Dates ahead for these">
        {dates.length ? <ul className="rows">{dates.map(e => <li className="ev" key={e.id}><span className="d num up">{fmtDate(e.start, e.precision)}</span><div><Ent id={e.entity} name={e.entityName} kind={e.kind} ticker={e.ticker} focus={e.focus} mark={false} /><p>{e.label}</p></div></li>)}</ul> : <p className="empty">None dated.</p>}</Cell>
    </Grid>
  );
}
