/**
 * The one format every change to the data travels in, whoever makes it: a scheduled check, an answer on the
 * Ask page, or a file you write by hand. `apply.ts` turns it into data; nothing else writes to the knowledge base.
 */
import type { Confidence, DatePrecision, EdgeProperties, Entity, KnowledgeBase, Metric, Modality, TimelineEvent } from '@/lib/types';

/** Where a fact comes from. `ref` is a name used inside this changeset only, such as "s1". */
export interface NewSource {
  ref: string;
  url: string;
  title: string;
  publisher: string | null;
  published_date: string | null;
  source_type: 'web_article' | 'sec_filing' | 'press_release' | 'regulatory_filing' | 'academic_paper' | 'interview' | 'other';
  /** Words copied from the page that prove the fact. */
  quote: string;
  /** Set by the quote check, never by the author. */
  check?: QuoteCheck;
}
/** `found`: the words are on the page. `missing`: the page opened and does not have them. `unread`: the page could not be read by a program. */
export type QuoteCheck = 'found' | 'missing' | 'unread';

export type NewEntity = Pick<Entity, 'id' | 'name' | 'entity_type' | 'roles'> & Partial<Pick<Entity, 'description' | 'location' | 'listing' | 'financing_details' | 'tags'>>
  & { status?: Partial<Entity['status']>; sources: string[] };

/** Only these fields can be changed on something already in the data. */
export const SETTABLE = ['name', 'description', 'listing.ticker', 'listing.exchange', 'status.ownership_status', 'status.operational_status', 'status.regulatory_status', 'status.status_note',
  'location.city', 'location.region_or_state', 'location.country_code', 'financing_details.amount_usd', 'financing_details.post_money_valuation_usd'] as const;
export interface SetField { entity: string; field: (typeof SETTABLE)[number]; to: string | number | null; from?: string | number | null; sources: string[] }

export interface NewLink {
  from: string; type: string; to: string;
  modality?: Modality;
  properties?: Partial<EdgeProperties>;
  confidence: Confidence;
  sources: string[];
}
export interface LinkEdit { link: string; modality?: Modality; confidence?: Confidence; properties?: Partial<EdgeProperties>; sources: string[] }
/** Takes a link out because its source does not support it. The log keeps what it said and why it went. */
export interface Removal { link: string; why: string; sources: string[] }
export type NewMetric = { entity: string; sources: string[] } & Pick<Metric, 'metric_key' | 'metric_type' | 'status_kind' | 'unit'> & Partial<Omit<Metric, 'id' | 'sources'>>;
export type NewDate = { entity: string; sources: string[]; event_key: string; label: string; event_type: TimelineEvent['event_type']; is_target: boolean; date_precision: DatePrecision; start_date: string; end_date: string };
export interface NewQuestion { about: string[]; category: string; priority: Confidence; topic: string; question: string }

export interface Changeset {
  title: string;
  /** Why, in a sentence or two. */
  note: string;
  sources: NewSource[];
  entities: NewEntity[];
  fields: SetField[];
  links: NewLink[];
  link_edits: LinkEdit[];
  removals: Removal[];
  metrics: NewMetric[];
  dates: NewDate[];
  questions: NewQuestion[];
  /** Ids of open questions these changes answer. They leave the open list and stay in the log. */
  answered: string[];
}
export const emptyChangeset = (title: string, note = ''): Changeset => ({ title, note, sources: [], entities: [], fields: [], links: [], link_edits: [], removals: [], metrics: [], dates: [], questions: [], answered: [] });

export type Origin = 'research' | 'check' | 'ask' | 'auto';
/** One line of the log: what was applied, when, and from where. */
export interface LogEntry {
  id: string;
  at: string;
  origin: Origin;
  title: string;
  note: string;
  /** Ids created or changed, so every fact can be traced back to the change that brought it. */
  touched: { entities: string[]; links: string[]; sources: string[] };
  /** `quote` keeps the exact words each new source was cited for. */
  evidence: { source: string; quote: string; check: QuoteCheck | null }[];
  fields: { entity: string; field: string; from: string | number | null; to: string | number | null }[];
  answered: { id: string; topic: string }[];
  removed: { id: string; from: string; type: string; to: string; why: string }[];
}
/** A saved answer from the Ask page. `session` and `turn` say which conversation it came from, so it is saved once. */
export interface Analysis { id: string; at: string; question: string; answer: string; change: string | null; about: string[]; session: string | null; turn: number }
export interface Log { changes: LogEntry[]; analyses: Analysis[] }

/** Something a scheduled check noticed. It is a pointer to look at, never a fact in the data. */
export interface Signal {
  id: string;
  check: string;
  entity: string | null;
  date: string;
  title: string;
  detail: string | null;
  url: string | null;
  /** For a gap: what the lookup searches for. */
  search?: string;
}
export interface CheckRun { check: string; at: string; ok: boolean; found: number; error: string | null; /** What the run did, in a sentence. */ note?: string }

/** `waiting`: to be read. `reading`: a run has it now. `saved` and `held`: it had new facts. The rest had none, and say why in `note`. */
export type PageState = 'waiting' | 'reading' | 'saved' | 'held' | 'nothing' | 'skipped' | 'unreadable' | 'failed';
/** A page the automatic research found. All of them are remembered, so none is paid for twice. */
export interface Page { id: string; url: string; title: string; found: string; at: string; state: PageState; note: string | null; /** 1 is read first. */ rank: number; tries: number; /** Other pages with the same story, in case this one cannot be read. */ also: string[] }
/** Changes the automatic research made ready but did not save, and why a person should look first. */
export interface HeldChange { id: string; at: string; page: string; change: Changeset; why: string[]; /** Set when it waits for a second source and not for a person: where it was read, who that page got it from, what it is about, and what to search for. */ confirm?: { url: string; origins: string[]; what: string; search: string } }

export interface Inbox { runs: CheckRun[]; cursors: Record<string, string>; signals: Signal[]; pages: Page[]; held: HeldChange[] }
/** Files and databases from before the automatic research have neither list. */
export const inboxOf = (x: Omit<Inbox, 'pages' | 'held'> & Partial<Inbox>): Inbox => ({ ...x, pages: x.pages ?? [], held: x.held ?? [] });

export interface Applied { kb: KnowledgeBase; entry: LogEntry; notes: string[] }
