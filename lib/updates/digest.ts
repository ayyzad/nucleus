/** The knowledge base as plain text, one line per fact, so the agent can search it with grep. */
import type { Entity, KnowledgeBase, Metric, Gap, Relationship } from '@/lib/types';

const nonNull = (o: object) => Object.entries(o).filter(([, v]) => v !== null && v !== undefined && v !== '').map(([k, v]) => `${k}=${typeof v === 'string' ? JSON.stringify(v) : v}`).join(' ');
const cites = (s: string[]) => (s.length ? ` [${s.join(' ')}]` : '');
const amount = (m: Metric) => (m.value != null ? `${m.value}` : `${m.min_value ?? ''}..${m.max_value ?? ''}`);

/** The words the data uses: roles, tags, units, link types and kinds of figure. */
export function vocabulary(kb: KnowledgeBase): string[] {
  const v = kb.meta.domain_vocab;
  return [`ROLES ${v.roles.join(' ')}`, `TAGS ${v.tags.join(' ')}`, `UNITS ${v.units.map(u => JSON.stringify(u)).join(' ')}`, `LINK_TYPES ${v.relationship_types.join(' ')}`,
    `METRIC_KEYS ${[...new Set(kb.entities.flatMap(e => e.metrics.map(m => `${m.metric_key}:${m.metric_type}:${m.unit}`)))].sort().join(' | ')}`,
    `QUESTION_CATEGORIES ${[...new Set(kb.open_gaps.map(g => g.category))].sort().join(' ')}`];
}
export function entityLines(e: Entity): string[] {
  const f = e.financing_details;
  return [
    `ENTITY ${e.id} "${e.name}" type=${e.entity_type} roles=${e.roles.join(',')} ownership=${e.status.ownership_status} operating=${e.status.operational_status} regulatory=${e.status.regulatory_status}${e.listing ? ` ticker=${e.listing.ticker}:${e.listing.exchange ?? '?'}` : ''}${e.location ? ` location=${[e.location.city, e.location.region_or_state, e.location.country_code].filter(Boolean).join('/')}` : ''}${e.tags.length ? ` tags=${e.tags.join(',')}` : ''}${f ? ` ${nonNull(f)}` : ''}${e.description ? ` description=${JSON.stringify(e.description)}` : ''}${e.status.status_note ? ` note=${JSON.stringify(e.status.status_note)}` : ''}${cites(e.sources)}`,
    ...(e.domain_specs ? [`  SPEC ${e.id} ${nonNull(e.domain_specs.attributes)}`] : []),
    ...e.metrics.map(m => `  METRIC ${e.id} ${m.metric_key} ${m.status_kind} ${m.qualifier} ${amount(m)} ${m.unit}${m.as_of_date ? ` as_of=${m.as_of_date}` : ''}${m.target_end_date ? ` target=${m.target_end_date}` : ''}${cites(m.sources)}`),
    ...e.dates.map(d => `  DATE ${e.id} ${d.start_date}${d.end_date !== d.start_date ? `..${d.end_date}` : ''} (${d.date_precision}) ${d.is_target ? 'TARGET' : 'HAPPENED'} key=${d.event_key} ${JSON.stringify(d.label)}${cites(d.sources)}`),
  ];
}
export const linkLine = (r: Relationship, name: Map<string, string>) => `LINK ${r.id} ${r.from_id} ${r.type} ${r.to_id} ("${name.get(r.from_id)}" to "${name.get(r.to_id)}") ${r.modality} ${r.confidence} ${nonNull(r.properties)}${cites(r.sources)}`;
export const questionLine = (g: Gap) => `QUESTION ${g.id} ${g.priority} about=${g.subject_ids.join(',')} ${JSON.stringify(g.research_question)}`;

export function digest(kb: KnowledgeBase): string {
  const name = new Map(kb.entities.map(e => [e.id, e.name]));
  return `${[
    `KNOWLEDGE BASE as of ${kb.meta.as_of}`, '', 'Each line starts with its kind: ENTITY, METRIC, DATE, LINK, SOURCE, QUESTION or CLAIM. Source ids are in square brackets.', '',
    ...vocabulary(kb), '', ...kb.entities.flatMap(entityLines), '', ...kb.relationships.map(r => linkLine(r, name)), '',
    ...Object.values(kb.sources).map(s => `SOURCE ${s.id} ${s.published_date ?? 'undated'} ${JSON.stringify(s.title ?? '')} ${s.publisher ?? ''} ${s.url ?? ''}`), '',
    ...kb.open_gaps.map(questionLine),
    ...kb.unverified_claims.map(c => `CLAIM ${c.id} about=${c.subject_ids.join(',')} ${JSON.stringify(c.claim)} to_verify=${JSON.stringify(c.verification_action)}`),
  ].join('\n')}\n`;
}
