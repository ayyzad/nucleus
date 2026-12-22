/** Flat rows for the client tables. */
import type { DealRow, EntityRow, LinkRow, MetricRow, PeopleRowLite } from '@/components/tables';
import { ent } from './ent';
import { metricNumber, metricValue } from './format';
import { backers, dealName, deals, partText, peopleRows, roundName, seats } from './invest';
import { BANDS, type Model } from './model';
import type { Entity, Relationship } from './types';

export const laneName = (m: Model, id: string) => [...m.lanes, ...BANDS].find(l => l.id === m.laneOf(id))?.name ?? '';

export const linkRow = (m: Model, r: Relationship): LinkRow => ({
  id: r.id, from: ent(m, r.from_id), to: ent(m, r.to_id), type: r.type, cat: m.catOf(r.type), mod: r.modality, conf: r.confidence, note: m.edgeNote(r) ?? null,
  amount: r.properties.amount_usd, pct: r.properties.ownership_pct, start: r.properties.start_date, prec: r.properties.date_precision,
  scopes: m.scopesOf(r.from_id).filter(s => m.scopesOf(r.to_id).includes(s)), focus: m.focusCore.has(r.from_id) || m.focusCore.has(r.to_id), src: m.src(r.sources),
});

export const metricRows = (m: Model, e: Entity): MetricRow[] => e.metrics.filter(x => x.metric_type !== 'sequence_order').map(x => {
  // a target is dated by when it is due, everything else by when it was true
  const due = x.status_kind === 'actual' ? null : x.target_end_date ?? x.target_start_date;
  const wholeYear = x.target_start_date?.slice(0, 4) === x.target_end_date?.slice(0, 4);
  return {
  id: x.id, ent: ent(m, e.id), key: x.metric_key, type: x.metric_type, kind: x.status_kind, shown: metricValue(x), n: metricNumber(x), unit: x.unit,
  date: due ?? x.as_of_date, prec: due ? (wholeYear ? 'year' : 'month') : x.as_of_precision, due: !!due,
  scopes: m.scopesOf(e.id), focus: m.focusCore.has(e.id), src: m.src(x.sources),
  };
});

export const entityRow = (m: Model, e: Entity): EntityRow => ({
  ent: ent(m, e.id), type: e.entity_type, roles: e.roles, cc: e.location?.country_code ?? null, op: e.status.operational_status, lane: laneName(m, e.id), tags: e.tags,
  scopes: m.scopesOf(e.id), focus: m.focusCore.has(e.id), deg: m.deg(e.id), ahead: m.upcoming.filter(x => x.entity === e.id).length, desc: e.description,
});

/** One row for each person on each deal; an investor with nobody named still gets a row. */
export function dealRows(m: Model): DealRow[] {
  const group = new Map(backers(m).map(b => [b.id, b.group]));
  const rounds = deals(m).filter(d => d.entity);
  const row = (company: string, seat: ReturnType<typeof seats>[number], round: (typeof rounds)[number] | null): DealRow[] =>
    (seat.people.length ? seat.people : [null]).map(a => ({
      id: `${round?.id ?? company}:${seat.id}:${a?.id ?? ''}`, company: ent(m, company), round: round && { id: round.id, label: dealName(m, round) }, date: round?.date ?? null, prec: round?.precision ?? null,
      investor: ent(m, seat.id), group: group.get(seat.id) ?? '', lead: seat.lead, person: a && ent(m, a.id), title: a?.title ?? null, part: a?.part ? partText(a.part) : seat.note, own: seat.own, conf: a?.conf ?? seat.conf,
      scopes: m.scopesOf(company), focus: m.focusCore.has(company), src: m.src(a?.sources ?? seat.sources),
    }));
  const inRound = new Set(rounds.flatMap(d => d.from.map(s => `${d.recipient}:${s.id}`)));
  const direct = m.E.filter(e => e.entity_type !== 'financing_round').flatMap(e => seats(m, e.id).filter(s => group.get(s.id) !== 'Government' && (s.people.length || !inRound.has(`${e.id}:${s.id}`))).flatMap(s => row(e.id, s, null)));
  return [...rounds.flatMap(d => d.from.flatMap(s => row(d.recipient, s, d))), ...direct];
}

/** Whoever runs something comes first, then the investors with most deals. */
export const peopleTable = (m: Model): PeopleRowLite[] => peopleRows(m).sort((a, b) => +b.runs - +a.runs || b.deals.length + b.own.length - a.deals.length - a.own.length).map(r => {
  const post = (now: boolean) => r.posts.filter(p => p.now === now && !(p.board && r.deals.some(d => d.company === p.org))).map(p => ({ org: ent(m, p.org), title: p.title }));
  const near = [r.id, ...r.own, ...r.deals.map(d => d.company), ...r.posts.map(p => p.org)];
  return {
    ent: ent(m, r.id), now: post(true), before: post(false), own: r.own.map(id => ent(m, id)), runs: r.runs, board: r.posts.some(p => p.board && p.now), desc: m.get(r.id).description,
    deals: r.deals.map(d => ({ firm: ent(m, d.firm), company: ent(m, d.company), did: d.board ?? [...new Set(d.rounds)].map(x => roundName(m, x)).join(', ') })),
    scopes: [...new Set(near.flatMap(id => m.scopesOf(id)))], focus: near.some(id => m.focusCore.has(id)), deg: m.deg(r.id),
  };
});
