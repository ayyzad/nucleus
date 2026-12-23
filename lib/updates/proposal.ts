/** What the agent on the Ask page may propose, as JSON Schema. The same schema checks files applied by hand. */
import { Ajv2020 } from 'ajv/dist/2020.js';
import { ChangesetError } from './apply';
import { emptyChangeset, SETTABLE, type Changeset } from './types';

const str = { type: 'string', minLength: 1 }, strN = { type: ['string', 'null'] }, numN = { type: ['number', 'null'] };
const date = { type: 'string', pattern: '^\\d{4}-\\d{2}-\\d{2}$' }, dateN = { type: ['string', 'null'], pattern: '^\\d{4}-\\d{2}-\\d{2}$' };
const refs = { type: 'array', items: str, minItems: 1, description: 'Names of sources in this change ("s1"), or ids of sources already in the data ("web:12").' };
const conf = { enum: ['high', 'medium', 'low'], description: 'high: a filing, regulator or the company itself says it. medium: press, trackers, databases. low: weak or conflicting.' };
const precision = { enum: ['day', 'month', 'quarter', 'half_year', 'year'] };
const modality = { enum: ['confirmed', 'planned', 'potential', 'conditional', 'considering', 'mou', 'historical'] };
const obj = (required: string[], properties: Record<string, object>, description?: string) => ({ type: 'object', additionalProperties: false, required, properties, ...(description ? { description } : {}) });
const list = (items: object, description: string) => ({ type: 'array', items, description });
const edge = obj([], {
  ownership_pct: numN, amount_usd: numN, min_volume: numN, max_volume: numN, volume_unit: strN, unit_count: numN, term_years: numN, program_round: numN, round_stage: strN, is_lead: { type: ['boolean', 'null'] }, is_current: { type: ['boolean', 'null'] },
  role_title: strN, market_segment: strN, start_date: dateN, end_date: dateN, date_precision: { enum: [...precision.enum, null] }, scope_note: strN, status_note: strN,
});

export const CHANGE_SCHEMA = obj(['title', 'note', 'sources'], {
  title: { type: 'string', minLength: 4, maxLength: 120, description: 'What changes, in a few plain words.' },
  note: { type: 'string', maxLength: 600, description: 'Why, in one or two sentences.' },
  sources: list(obj(['ref', 'url', 'title', 'publisher', 'published_date', 'source_type', 'quote'], {
    ref: { type: 'string', pattern: '^s\\d+$' }, url: { type: 'string', pattern: '^https?://' }, title: str, publisher: strN, published_date: dateN,
    source_type: { enum: ['web_article', 'sec_filing', 'press_release', 'regulatory_filing', 'academic_paper', 'interview', 'other'] },
    quote: { type: 'string', minLength: 12, maxLength: 700, description: 'Copied word for word from the page. The server opens the page and looks for these words. Join separate passages with "...".' },
  }), 'Every page the facts below come from.'),
  entities: list(obj(['id', 'name', 'entity_type', 'roles', 'sources'], {
    id: { type: 'string', pattern: '^[a-z][a-z0-9_]*$', description: 'New, lower case, words joined by underscores.' }, name: str,
    entity_type: { enum: ['company', 'investor', 'person', 'agency', 'institution', 'program', 'facility', 'project', 'product_model', 'financing_round', 'asset', 'stage'], description: 'stage: a new step of the chain, added by hand only. Never propose one.' },
    roles: { type: 'array', items: str, minItems: 1, description: 'From the role list at the top of the knowledge file.' }, description: strN,
    location: { anyOf: [{ type: 'null' }, obj(['city', 'region_or_state', 'country_code', 'scope_note'], { city: strN, region_or_state: strN, country_code: { type: ['string', 'null'], pattern: '^[A-Z]{2}$' }, scope_note: strN })] },
    listing: { anyOf: [{ type: 'null' }, obj(['ticker', 'exchange'], { ticker: str, exchange: strN })] },
    status: obj([], { ownership_status: str, operational_status: str, regulatory_status: str, status_note: strN }),
    financing_details: { anyOf: [{ type: 'null' }, obj(['issuer_entity_id', 'instrument_type', 'round_stage', 'amount_usd', 'post_money_valuation_usd'], { issuer_entity_id: str, instrument_type: { enum: ['equity_round', 'credit_facility', 'debt_offering', 'grant', 'public_offering', 'other'] }, round_stage: { type: 'string', pattern: '^[a-z0-9_]+$' }, amount_usd: numN, post_money_valuation_usd: numN })] },
    tags: { type: 'array', items: str }, sources: refs,
  }), 'New companies, people, investors, rounds and so on. A round also needs a RAISED_FINANCING link from the company, and PARTICIPATES_IN_FINANCING links from its investors.'),
  fields: list(obj(['entity', 'field', 'to', 'sources'], { entity: str, field: { enum: [...SETTABLE] }, to: { type: ['string', 'number', 'null'] }, from: { type: ['string', 'number', 'null'], description: 'The value there now, as a safety check.' }, sources: refs }), 'Corrections to something already in the data.'),
  links: list(obj(['from', 'type', 'to', 'confidence', 'sources'], { from: str, type: str, to: str, modality, properties: edge, confidence: conf, sources: refs }), 'New links between entities. If the same link exists, the source is added to it.'),
  link_edits: list(obj(['link', 'sources'], { link: { type: 'string', pattern: '^r\\d{3,}$' }, modality, confidence: conf, properties: edge, sources: refs }), 'Changes to an existing link, such as marking a job as ended with is_current false and an end_date.'),
  removals: list(obj(['link', 'why', 'sources'], { link: { type: 'string', pattern: '^r\\d{3,}$' }, why: { type: 'string', minLength: 10, maxLength: 400 }, sources: refs }), 'Links to take out because the page they cite does not support them. If a link was true once and ended, use link_edits instead.'),
  metrics: list(obj(['entity', 'metric_key', 'metric_type', 'status_kind', 'unit', 'sources'], {
    entity: str, metric_key: { type: 'string', pattern: '^[a-z0-9_]+$' }, metric_type: { type: 'string', pattern: '^[a-z0-9_]+$' }, status_kind: { enum: ['actual', 'target', 'contracted', 'static_spec', 'cap_limit', 'claim', 'estimate'] },
    value: numN, min_value: numN, max_value: numN, qualifier: { enum: ['exact', 'up_to', 'at_least', 'range', 'approx'] }, unit: str, as_of_date: dateN, as_of_precision: { enum: [...precision.enum, null] }, target_start_date: dateN, target_end_date: dateN, sources: refs,
  }), 'New figures. Reuse the key, type and unit the knowledge file already uses for the same kind of figure.'),
  dates: list(obj(['entity', 'event_key', 'label', 'event_type', 'is_target', 'date_precision', 'start_date', 'end_date', 'sources'], {
    entity: str, event_key: { type: 'string', pattern: '^[a-z0-9_]+$' }, label: str, event_type: { enum: ['corporate', 'financing', 'regulatory', 'technical_milestone', 'commercial_contract', 'construction', 'operations_target', 'deadline', 'media_report', 'other'] },
    is_target: { type: 'boolean', description: 'true for a plan, false for something that happened. To record that a target was met, reuse its event_key with false.' }, date_precision: precision, start_date: date, end_date: date, sources: refs,
  }), 'Dated events. For a month, quarter or year give its first and last day.'),
  questions: list(obj(['about', 'category', 'priority', 'topic', 'question'], { about: { type: 'array', items: str, minItems: 1 }, category: str, priority: { enum: ['high', 'medium', 'low'] }, topic: str, question: str }), 'Questions the sources leave open.'),
  answered: list(str, 'Ids of open questions (gap_01) that these sources now settle.'),
});

let check: ReturnType<Ajv2020['compile']> | null = null;
/** Untrusted input in, complete changeset out, or a list of what is wrong with it. */
export function parseChangeset(input: unknown): Changeset {
  check ??= new Ajv2020({ allErrors: true, strict: false }).compile(CHANGE_SCHEMA);
  if (!check(input)) throw new ChangesetError((check.errors ?? []).slice(0, 25).map(e => `${e.instancePath || 'the change'} ${e.message}${e.params.additionalProperty ? ` (${e.params.additionalProperty})` : ''}${e.params.allowedValues ? `: ${e.params.allowedValues.join(', ')}` : ''}`));
  return { ...emptyChangeset(''), ...(input as Partial<Changeset>) };
}
