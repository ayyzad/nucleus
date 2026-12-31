/** TypeScript view of schemas/research_knowledge_base.core.schema.json. Industry-agnostic. */
import type { IconName } from './explore/icons';
import type { Group } from './explore/model';

export type EntityType =
  | 'company' | 'investor' | 'person' | 'agency' | 'institution' | 'program' | 'facility'
  | 'project' | 'product_model' | 'financing_round' | 'stage' | 'country' | 'stock' | 'asset';

export type Confidence = 'high' | 'medium' | 'low';
export type Modality = 'confirmed' | 'planned' | 'potential' | 'conditional' | 'considering' | 'mou' | 'historical';
export type DatePrecision = 'day' | 'month' | 'quarter' | 'half_year' | 'year';

export interface Metric {
  id: string;
  metric_key: string;
  metric_type: string;
  status_kind: 'actual' | 'target' | 'contracted' | 'static_spec' | 'cap_limit' | 'claim' | 'estimate';
  value: number | null;
  min_value: number | null;
  max_value: number | null;
  qualifier: 'exact' | 'up_to' | 'at_least' | 'range' | 'approx';
  unit: string;
  as_of_date: string | null;
  as_of_precision: DatePrecision | null;
  target_start_date: string | null;
  target_end_date: string | null;
  sources: string[];
}

export interface TimelineEvent {
  id: string;
  event_key: string;
  label: string;
  event_type: string;
  is_target: boolean;
  date_precision: DatePrecision;
  start_date: string;
  end_date: string;
  sources: string[];
}

export interface Entity {
  id: string;
  name: string;
  entity_type: EntityType;
  roles: string[];
  description: string | null;
  location: { city: string | null; region_or_state: string | null; country_code: string | null; scope_note: string | null } | null;
  status: { ownership_status: string; operational_status: string; regulatory_status: string; status_note: string | null };
  listing: { ticker: string; exchange: string | null } | null;
  domain_specs: { spec_type: string; attributes: Record<string, string | number | boolean | null> } | null;
  financing_details: {
    issuer_entity_id: string;
    instrument_type: string;
    round_stage: string;
    amount_usd: number | null;
    post_money_valuation_usd: number | null;
  } | null;
  metrics: Metric[];
  dates: TimelineEvent[];
  tags: string[];
  sources: string[];
}

export interface EdgeProperties {
  ownership_pct: number | null;
  amount_usd: number | null;
  min_volume: number | null;
  max_volume: number | null;
  volume_unit: string | null;
  unit_count: number | null;
  term_years: number | null;
  program_round: number | null;
  round_stage: string | null;
  is_lead: boolean | null;
  is_current: boolean | null;
  role_title: string | null;
  market_segment: string | null;
  start_date: string | null;
  end_date: string | null;
  date_precision: DatePrecision | null;
  scope_note: string | null;
  status_note: string | null;
}

export interface Relationship {
  id: string;
  from_id: string;
  type: string;
  to_id: string;
  modality: Modality;
  properties: EdgeProperties;
  sources: string[];
  confidence: Confidence;
}

export interface Source {
  id: string;
  source_type: string;
  resolution_status: string;
  topic_scope: string;
  url: string | null;
  title: string | null;
  publisher: string | null;
  published_date: string | null;
}

export interface Claim {
  id: string;
  subject_ids: string[];
  category: string;
  claim: string;
  priority: Confidence;
  verification_action: string;
  target_date: string | null;
}

export interface Gap {
  id: string;
  subject_ids: string[];
  category: string;
  priority: Confidence;
  topic: string;
  research_question: string;
}

export interface KnowledgeBase {
  meta: {
    schema_version: string;
    domain: string;
    as_of: string;
    counts: Record<string, number>;
    domain_vocab: { roles: string[]; tags: string[]; units: string[]; relationship_types: string[] };
    source_note: string;
  };
  sources: Record<string, Source>;
  entities: Entity[];
  relationships: Relationship[];
  unverified_claims: Claim[];
  open_gaps: Gap[];
}

/* ---------- Shapes sent to client components ---------- */

/** Eight visual families: the last two are only in the research that is not about one industry. Hue is shared with the edge category of the same domain. */
export type Kind = 'listed' | 'private' | 'capital' | 'asset' | 'public' | 'person' | 'topic' | 'idea' | 'stage';

export interface GNode {
  id: string;
  name: string;
  short: string;
  type: EntityType;
  kind: Kind;
  /** On the map of the research: its icon and the group whose colour it has. */
  icon?: IconName;
  tone?: Group;
  ticker: string | null;
  /** Lane id in the supply chain map (a stage id, an extra lane id, or a band id). */
  lane: string;
  /** Stages this entity touches; planned = not yet confirmed. */
  stages: { id: string; n: number; planned: boolean }[];
  roles: string[];
  group: string;
  cc: string | null;
  op: string;
  deg: number;
  desc: string | null;
  scopes: string[];
  /** Part of the industry's focus (TRISO, for nuclear). */
  focus: boolean;
}

export interface GEdge {
  id: string;
  from: string;
  to: string;
  type: string;
  /** The words for it from `from` to `to`, where the data brings its own. Otherwise they are made from the type. */
  verb?: string;
  cat: string;
  conf: Confidence;
  mod: Modality;
  /** True when the link is not yet a fact (planned, potential, MOU…). */
  fwd: boolean;
  /** Link to a supply-chain stage node; lanes already show this. */
  hub: boolean;
  note: string | null;
  /** Words for the line itself, where the link type would mislead. */
  say?: string;
}

export interface EventRow {
  id: string;
  entity: string;
  entityName: string;
  kind: Kind;
  ticker: string | null;
  lane: string;
  label: string;
  type: string;
  target: boolean;
  start: string;
  end: string;
  precision: DatePrecision;
  /** upcoming: ends on or after the as-of date. overdue: a target whose window has closed. */
  phase: 'past' | 'upcoming' | 'overdue';
  scopes: string[];
  focus: boolean;
  sources: SrcLite[];
}

export interface SrcLite { id: string; url: string | null; title: string | null; publisher: string | null }
