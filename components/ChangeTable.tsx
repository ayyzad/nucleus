'use client';
/** Proposed or saved changes in words, each beside the quote that backs it. */
import type { ReactNode } from 'react';
import { fmtDate, human, money, relHuman } from '@/lib/format';
import type { Changeset, QuoteCheck } from '@/lib/updates/types';
import { HeadRow, Row, Table } from './Table';

const CHECK: Record<QuoteCheck, [string, string]> = { found: ['b-pos', 'Quote is on the page'], unread: ['b-warn', 'Page blocks programs, open it to check'], missing: ['b-neg', 'Quote is not on the page'] };
const val = (v: unknown) => (v === null || v === undefined || v === '' ? 'nothing' : typeof v === 'number' && Math.abs(v) >= 10_000 ? money(v) : /^[a-z0-9_]+$/.test(String(v)) ? human(String(v)) : String(v));

export function ChangeTable({ change, checks, name }: { change: Changeset; checks: Record<string, QuoteCheck>; name: (id: string) => string }) {
  const fresh = new Map(change.entities.map(e => [e.id, e.name])), n = (id: string) => fresh.get(id) ?? name(id), src = new Map(change.sources.map(s => [s.ref, s]));
  const rows: { what: string; text: ReactNode; conf?: string; sources: string[] }[] = [
    ...change.entities.map(e => ({ what: 'New entry', text: <><b>{e.name}</b>, {human(e.entity_type).toLowerCase()}{e.listing ? `, listed as ${e.listing.ticker}` : ''}{e.financing_details?.amount_usd ? `, ${money(e.financing_details.amount_usd)}` : ''}{e.description && <div className="muted">{e.description}</div>}</>, sources: e.sources })),
    ...change.fields.map(f => ({ what: 'Correction', text: <><b>{n(f.entity)}</b>: {human(f.field.split('.').at(-1)!).toLowerCase()} becomes {val(f.to)}{f.from !== undefined && <span className="muted"> (was {val(f.from)})</span>}</>, sources: f.sources })),
    ...change.links.map(l => { const p = l.properties ?? {}; return { what: 'New link', conf: l.confidence, text: <><b>{n(l.from)}</b> {relHuman(l.type)} <b>{n(l.to)}</b><div className="muted">{[p.role_title, p.is_lead ? 'lead' : null, p.ownership_pct != null ? `${p.ownership_pct}%` : null, p.amount_usd ? money(p.amount_usd) : null, p.is_current === false ? 'ended' : null, fmtDate(p.start_date ?? null, p.date_precision ?? null), l.modality && l.modality !== 'confirmed' ? human(l.modality).toLowerCase() : null, p.scope_note].filter(Boolean).join(', ')}</div></>, sources: l.sources }; }),
    ...change.link_edits.map(l => ({ what: 'Link change', conf: l.confidence, text: <><b>{name(l.link)}</b><div className="muted">{[l.modality && human(l.modality).toLowerCase(), ...Object.entries(l.properties ?? {}).map(([k, v]) => `${human(k).toLowerCase()}: ${typeof v === 'boolean' ? (v ? 'yes' : 'no') : val(v)}`)].filter(Boolean).join(', ')}</div></>, sources: l.sources })),
    ...change.removals.map(r => ({ what: 'Link removed', text: <><b>{name(r.link)}</b><div className="muted">{r.why}</div></>, sources: r.sources })),
    ...change.metrics.map(m => ({ what: 'New figure', text: <><b>{n(m.entity)}</b>: {human(m.metric_key).toLowerCase()} {m.value ?? `${m.min_value ?? ''} to ${m.max_value ?? ''}`} {m.unit}, {human(m.status_kind).toLowerCase()}</>, sources: m.sources })),
    ...change.dates.map(d => ({ what: d.is_target ? 'New target date' : 'New event', text: <><b>{n(d.entity)}</b>, {fmtDate(d.start_date, d.date_precision)}: {d.label}</>, sources: d.sources })),
    ...change.questions.map(q => ({ what: 'New question', text: q.question, sources: [] })),
    ...change.answered.map(id => ({ what: 'Question answered', text: name(id), sources: [] })),
  ];
  return (
    <Table><thead><HeadRow><th>Change</th><th>Detail</th><th>Confidence</th><th>Source and its words</th></HeadRow></thead><tbody>
      {rows.map((r, i) => <Row key={i}><td className="nowrap">{r.what}</td><td className="wide">{r.text}</td><td className="nowrap">{r.conf ? human(r.conf) : <span className="none">–</span>}</td>
        <td className="wide quotes">{r.sources.map(id => { const s = src.get(id), c = s && checks[id]; return s ? <div key={id}><a className="link" href={s.url} target="_blank" rel="noopener noreferrer nofollow">{s.publisher ?? s.title}</a>{s.published_date && <span className="muted"> {fmtDate(s.published_date)}</span>}<blockquote>{s.quote}</blockquote>{c && <span className={`badge ${CHECK[c][0]}`}>{CHECK[c][1]}</span>}</div> : <div key={id} className="muted">Already on file as {id.replace('web:', '#')}</div>; })}</td></Row>)}
    </tbody></Table>
  );
}
