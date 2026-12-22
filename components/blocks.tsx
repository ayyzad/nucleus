/** Server-rendered building blocks shared by several pages. */
import Link from 'next/link';
import type { ReactNode } from 'react';
import { ent } from '@/lib/ent';
import type { capacityBars } from '@/lib/focus';
import { fmtDate, human, metricValue, money } from '@/lib/format';
import { dealName, partText, roundName, type Deal, type Helper, type Seat, type StageRead } from '@/lib/invest';
import type { Model } from '@/lib/model';
import type { EventRow, Gap } from '@/lib/types';
import { Badge, Ent, FocusMark, Srcs } from './ui';

export const Head = ({ title, children, side, crumb }: { title: ReactNode; children?: ReactNode; side?: ReactNode; crumb?: ReactNode }) => (
  <header className="head"><div>{crumb && <div className="crumb">{crumb}</div>}<h1>{title}</h1>{children && <p>{children}</p>}</div>{side && <div className="filters">{side}</div>}</header>
);

export const Section = ({ title, note, children, id, action }: { title: string; note?: ReactNode; children: ReactNode; id?: string; action?: ReactNode }) => (
  <section id={id}><div className="section-h"><h2>{title}</h2>{action}{note && <p>{note}</p>}</div>{children}</section>
);

/** One square per player at each step. Filled = confirmed link, hollow = planned, dotted = role only. */
export function ChainStrip({ m, stages, base }: { m: Model; stages: StageRead[]; base: string }) {
  const word = { confirmed: 'confirmed', planned: 'planned', role: 'role only, no sourced link yet' };
  const f = m.ind.focus;
  return (
    <div>
      <div className="cells chain" style={{ ['--n' as string]: stages.length }}>
        {stages.map(s => {
          const topic = m.ind.laneTopic?.[s.id];
          const hot = s.members.filter(x => m.focusCore.has(x.id)).length;
          return (
            <div className="lane" key={s.id}>
              <h3>{topic ? <Link href={`${base}/topics/${topic}`}>{s.name}</Link> : s.name}</h3>
              <div className="units">
                {[...s.members].sort((a, b) => +m.focusCore.has(b.id) - +m.focusCore.has(a.id)).map(x => {
                  const n = m.nodeById.get(x.id)!;
                  return <Link key={x.id} prefetch={false} href={`${base}/entities/${x.id}`} className={`u ${x.presence}${n.focus ? ' focus' : ''}`} data-tip={`${n.name}${n.ticker ? ` (${n.ticker})` : ''}, ${word[x.presence]}`} aria-label={`${n.name}, ${word[x.presence]}`} />;
                })}
              </div>
              <div className="sub"><span className="num" style={{ color: 'var(--text)' }}>{s.confirmed}</span> {s.kind === 'demand' ? 'buyers' : 'confirmed'}{s.planned > 0 && <>, <span className="num" style={{ color: 'var(--text)' }}>{s.planned}</span> planned</>}{s.role > 0 && <>, <span className="num" style={{ color: 'var(--text)' }}>{s.role}</span> unlinked</>}<br />
                {s.listed ? `${s.listed} listed` : 'none listed on file'}{f && hot > 0 && <span style={{ color: 'var(--accent)' }}>, {hot} in {f.name}</span>}</div>
            </div>
          );
        })}
      </div>
      <div className="key" style={{ marginTop: 8 }}>
        <span><i className="u" />Confirmed at this step</span><span><i className="u planned" />Planned</span><span><i className="u role" />Has the role, no sourced link yet (unlinked)</span>
        {f && <span><i className="u confirmed focus" />{f.name} chain</span>}
        <span>Confirmed means sources confirm the role, not commercial output.</span>
      </div>
    </div>
  );
}

export function EventList({ m, rows, limit, empty = 'No dated events in the sources.' }: { m: Model; rows: EventRow[]; limit?: number; empty?: string }) {
  if (!rows.length) return <p className="empty">{empty}</p>;
  return (
    <ul className="rows">
      {rows.slice(0, limit).map(e => (
        <li className="ev" key={e.id}>
          <span className={`d num${e.phase === 'upcoming' ? ' up' : ''}`}>{fmtDate(e.start, e.precision)}</span>
          <div><Ent {...ent(m, e.entity)} mark={false} /><p>{e.label}{e.phase === 'overdue' && <> <span className="badge b-neg">Date passed, outcome not recorded</span></>}</p></div>
        </li>
      ))}
    </ul>
  );
}

export function DealList({ m, rows, limit }: { m: Model; rows: Deal[]; limit?: number }) {
  if (!rows.length) return <p className="empty">No rounds or awards in the sources.</p>;
  return (
    <ul className="rows">
      {rows.slice(0, limit).map(d => (
        <li className="ev" key={d.id}>
          <span className="d num">{fmtDate(d.date, d.precision) || 'Undated'}</span>
          <div style={{ display: 'flex', gap: 10, justifyContent: 'space-between' }}>
            <div><Ent {...ent(m, d.recipient)} mark={false} /><p>{dealName(m, d)}{d.from.length > 0 && <>, {d.from.slice(0, 2).map(x => m.nodeById.get(x.id)!.short).join(', ')}{d.from.length > 2 && ` and ${d.from.length - 2} more`}</>}</p></div>
            <span className="num" style={{ flex: 'none' }}>{d.amount ? money(d.amount) : <span className="none">Not stated</span>}</span>
          </div>
        </li>
      ))}
    </ul>
  );
}

const Nobody = () => <span className="none keep">Nobody named in the sources</span>;

/** People who worked on one position, with what each did. */
export function Helpers({ m, list, none = <Nobody /> }: { m: Model; list: Helper[]; none?: ReactNode }) {
  if (!list.length) return none;
  return <div className="stack">{list.map(h => {
    const by = new Map<string, string[]>();
    h.parts.forEach(x => { const t = partText(x.text); by.set(t, [...(by.get(t) ?? []), ...(x.round ? [roundName(m, x.round)] : [])]); });
    const did = [h.board, ...[...by].filter(([t]) => !(h.board && /board/i.test(t))).map(([t, rs]) => (rs.length ? `${t} (${rs.join(', ')})` : t))].filter((x): x is string => !!x);
    return <div key={h.id}><Ent {...ent(m, h.id)} />{h.title && <span className="xs muted"> {h.title}</span>}{did.length > 0 && <div className="xs muted">{did.join('. ')}</div>}</div>;
  })}</div>;
}

/** Every investor in one round and who acted for it. */
export function SeatTable({ m, seats }: { m: Model; seats: Seat[] }) {
  return (
    <div className="tw cards"><table><thead><tr><th>Investor</th><th>Person</th><th>What they did</th><th>Confidence</th><th>Sources</th></tr></thead>
      <tbody>{seats.flatMap(s => (s.people.length ? s.people : [null]).map((a, i) => (
        <tr key={`${s.id}:${a?.id ?? ''}`} className={i ? 'cont' : undefined}>
          <td>{i === 0 && <><Ent {...ent(m, s.id)} />{s.lead && <span className="badge b-acc" style={{ marginLeft: 8 }}>Lead</span>}{s.note && <div className="xs muted">{s.note}</div>}</>}</td>
          <td>{a ? <><Ent {...ent(m, a.id)} />{a.title && <div className="xs muted">{a.title}</div>}</> : s.own ? <span className="muted">Own money</span> : <Nobody />}</td>
          <td className="wide muted">{a?.part && partText(a.part)}</td><td><Badge v={a?.conf ?? s.conf} /></td><td><Srcs items={m.src(a?.sources ?? s.sources)} max={3} /></td>
        </tr>)))}</tbody></table></div>
  );
}
export function GapList({ m, gaps, limit }: { m: Model; gaps: Gap[]; limit?: number }) {
  return (
    <ul className="rows">
      {gaps.slice(0, limit).map(g => (
        <li key={g.id}><h3>{g.topic}</h3><p className="muted">{g.research_question}</p>
          <div className="tags ents">{g.subject_ids.filter(id => m.nodeById.has(id) && m.get(id).entity_type !== 'stage').map(id => <Ent key={id} {...ent(m, id)} />)}</div></li>
      ))}
    </ul>
  );
}

export function CapacityChart({ m, c }: { m: Model; c: ReturnType<typeof capacityBars>[number] }) {
  const max = Math.max(...c.bars.map(b => b.value));
  return (
    <figure>
      <div className="cell-h"><h2>{c.title}</h2><span className="muted small">{c.unit}</span></div>
      <div className="bars">
        {c.bars.map(b => (
          <div key={b.key} className={`bar${b.actual ? '' : ' target'}`} title={`${m.get(b.entity).name}: ${metricValue(b.metric)} ${b.metric.unit}, ${b.actual ? 'running' : 'target'}`}>
            <Link className="ent" prefetch={false} href={`/${m.ind.slug}/entities/${b.entity}`}><span className="nm">{b.label}</span></Link>
            <div className="track"><div className="fill" style={{ width: `calc((100% - 150px) * ${b.value / max})` }} /><span className="val num">{metricValue(b.metric)}</span><span className="xs muted">{b.actual ? 'running' : b.metric.target_start_date || b.metric.target_end_date ? `target ${fmtDate(b.metric.target_end_date ?? b.metric.target_start_date, 'year')}` : 'target'}</span></div>
          </div>
        ))}
      </div>
      <div className="key" style={{ marginTop: 14 }}><span><i style={{ width: 14, height: 10, background: 'var(--accent)' }} />Running</span><span><i style={{ width: 14, height: 10, background: 'repeating-linear-gradient(135deg, var(--accent) 0 1.5px, transparent 1.5px 4px)', boxShadow: 'inset 0 0 0 1px var(--accent)' }} />Announced target</span></div>
      <figcaption className="muted small" style={{ marginTop: 10 }}>{c.note}</figcaption>
    </figure>
  );
}

/** Cross-section of a coated particle, innermost layer first. */
export function Particle({ layers }: { layers: { name: string; job: string; r: number; fill: string }[] }) {
  const cx = 170, cy = 170, x = 352;
  const out = [...layers].reverse();
  return (<>
    <svg className="particle" viewBox="0 0 620 340" role="img" aria-label={`Cross-section: ${layers.map(l => l.name).join(', ')}`}>
      {out.map(l => <circle key={l.name} cx={cx} cy={cy} r={l.r} fill={l.fill} stroke="var(--bg)" strokeWidth="2" />)}
      {layers.map((l, i) => {
        const inner = i ? layers[i - 1].r : 0, mid = i ? (l.r + inner) / 2 : 0;
        const y = 300 - i * 65, a = Math.asin(Math.max(-1, Math.min(1, (y - cy) / 190)));
        const px = cx + Math.cos(a) * mid, py = cy + Math.sin(a) * mid;
        return <g key={l.name}><path d={`M${px},${py}L${x - 26},${y}H${x - 8}`} fill="none" stroke="var(--text)" strokeWidth="1" /><circle cx={px} cy={py} r="3" fill="var(--text)" stroke="var(--bg)" /><text x={x} y={y - 1}>{l.name}</text><text className="s" x={x} y={y + 15}>{l.job}</text></g>;
      })}
    </svg>
    <ul className="particle-key">{out.map(l => <li key={l.name}><b>{l.name}.</b> {l.job}</li>)}</ul>
  </>);
}

export const SrcCell = ({ m, ids, max }: { m: Model; ids: string[]; max?: number }) => <Srcs items={m.src(ids)} max={max} />;
export { FocusMark };
