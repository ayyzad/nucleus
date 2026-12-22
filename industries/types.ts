import type { Entity, KnowledgeBase, Relationship } from '@/lib/types';
import type { Inbox, Log } from '@/lib/updates/types';

export interface TopicDef {
  id: string;
  group: string;
  name: string;
  blurb: string;
  /** Ids of the core entities. Neighbours and links are derived from these. */
  core: () => string[];
}

export interface EdgeCategory {
  id: string;
  label: string;
  /** CSS custom property that holds the colour. */
  color: string;
  types: string[];
}

/** How a relationship reads from one end. `out` = this entity is `from_id`; `in` = it is `to_id`. */
export type LensGroup = 'upstream' | 'downstream' | 'backers' | 'holdings' | 'oversight' | 'partners' | 'people' | 'rivals';

/** One value on a capacity chart, read from an entity's metrics. */
export interface CapacityRow { entity: string; metric: string; status?: 'actual' | 'target' | 'estimate'; label?: string }

/** The part of an industry you care about most. Gets its own page and is lit up everywhere else. */
export interface FocusConfig {
  slug: string;
  name: string;
  headline: string;
  description: string;
  core: (kb: KnowledgeBase) => string[];
  /** Optional cutaway diagram for the page header, innermost layer first. `r` is the outer radius, up to 160. */
  layers?: { name: string; job: string; r: number; fill: string }[];
  /** The charts on its page. Which plants go on them is a pick. */
  capacity: { id: string; title: string; unit: string }[];
  /** Who supplies whom: one row per end product developer. */
  pairing: {
    title: string;
    userRoles: string[];
    makerRoles: string[];
    makerTypes: string[];
    inputTypes: string[];
    allocationTypes: string[];
    buyerTypes: string[];
    labels: { user: string; maker: string; input: string; allocation: string; buyer: string };
  };
}

/**
 * How an industry is laid out: its steps, wording, colours and rules. This is code, and it names no company.
 * Whatever does name one is a pick, and lives with the data.
 */
export interface IndustryConfig {
  /** URL segment: /[slug] */
  slug: string;
  /** Product name in the header. */
  name: string;
  /** Industry name, e.g. "Nuclear". */
  sector: string;
  headline: string;
  description: string;
  /** Files in /schemas, shown and downloadable on the data model page. */
  files: { core: string; overlay: string };

  /** Named slices of the knowledge base. The first must contain everything. `extra` holds the ids picked for this scope by hand. */
  scopes: { id: string; label: string; ids: (kb: KnowledgeBase, extra: (scope: string) => Set<string>) => Set<string> }[];

  /** Lanes to the right of the supply-chain stages (demand side). */
  demandLanes: { id: string; name: string; roles: string[] }[];
  /** Used when an entity has no OPERATES_AT link to a stage. */
  roleToLane: Record<string, string>;
  /** Relationship types that place an entity in a stage. */
  stageLinkTypes: string[];

  /** Sub-groups for the "grouped by role" layout, first match wins. */
  companyGroups: [role: string, label: string][];

  edgeCategories: EdgeCategory[];
  /** Reads each relationship from both ends. Unlisted types fall back to partners. */
  lens: Record<string, { out: LensGroup; in: LensGroup }>;

  /** Roles that supply a stage without being a player in it. */
  supportRoles?: string[];
  focus?: FocusConfig;

  topics: (kb: KnowledgeBase) => TopicDef[];
  /** Topic opened from a stage or demand lane. */
  laneTopic?: Record<string, string>;

  /** Searches the automatic research makes every day. The companies in the data are searched for besides these. */
  research?: { queries: string[] };
}

/** Choices that name things in the data. Schema: schemas/dataset.schema.json. */
export interface Picks {
  /** Ids that belong to a scope besides the ones its rule finds, by scope id. */
  scopes?: Record<string, string[]>;
  /** Ids a topic's rule misses, and a line of your own to introduce it, by topic id. */
  topics?: Record<string, { ids?: string[]; blurb?: string }>;
  /** Hand placements for entities the lane rules cannot place. */
  laneOverrides?: Record<string, string>;
  shortNames?: Record<string, string>;
  /** Shown as a topic of its own: what the last big revision added. */
  changes?: { version: string; previous: string; entities: string[] };
  focus?: {
    /** Shown beside the core in the network: the programs and suppliers it depends on. */
    enablers?: string[];
    /** Users to list although the rules would leave them out. */
    extraUsers?: string[];
    /** What goes on each capacity chart, by chart id. */
    capacity?: Record<string, { rows: CapacityRow[]; note: string }>;
  };
  checks?: ChecksConfig;
  /** Searches of your own for the automatic research, and sites it should never read. */
  research?: { queries?: string[]; skip?: string[] };
  /** Example questions on the Ask page. */
  askExamples?: string[];
}

/** Everything that is data rather than code. It lives in the database, or in one JSON file per industry. */
export interface Dataset {
  kb: KnowledgeBase;
  /** What changed and why, with saved answers. Written by the update tools, never by hand. */
  log: Log;
  /** What the scheduled checks noticed. */
  inbox: Inbox;
  picks: Picks;
}

export interface Focus extends FocusConfig {
  enablers: string[];
  capacity: (FocusConfig['capacity'][number] & { rows: CapacityRow[]; note: string })[];
  pairing: FocusConfig['pairing'] & { extraUsers: string[] };
}
/** Layout and data together: what every page works from. */
export interface Industry extends IndustryConfig, Dataset { focus?: Focus; /** Made-up data that ships with the code. */ sample: boolean }

export function join(c: IndustryConfig, d: Dataset, sample = false): Industry {
  const f = d.picks.focus;
  return {
    ...c, kb: d.kb, log: d.log, inbox: d.inbox, picks: d.picks, sample,
    focus: c.focus && {
      ...c.focus, enablers: f?.enablers ?? [], pairing: { ...c.focus.pairing, extraUsers: f?.extraUsers ?? [] },
      capacity: c.focus.capacity.flatMap(x => { const p = f?.capacity?.[x.id]; return p ? [{ ...x, ...p }] : []; }),
    },
  };
}

/** Small query helpers shared by topic definitions. */
export function topicHelpers(kb: KnowledgeBase) {
  const E = kb.entities, R = kb.relationships;
  const cc = (e: Entity) => e.location?.country_code ?? '';
  const has = (e: Entity, ...tags: string[]) => e.tags.some(t => tags.includes(t));
  const role = (e: Entity, ...roles: string[]) => e.roles.some(r => roles.includes(r));
  const ids = (f: (e: Entity) => boolean) => E.filter(f).map(e => e.id);
  const linked = (types: string[], side: 'from' | 'to') =>
    R.filter((r: Relationship) => types.includes(r.type)).map(r => (side === 'from' ? r.from_id : r.to_id));
  return { E, R, cc, has, role, ids, linked, byId: new Map(E.map(e => [e.id, e])) };
}

/** What the scheduled checks look up for this industry. Every part is optional. */
export interface ChecksConfig {
  /** SEC registration number (CIK) by entity id, for companies that file without a ticker, such as private ones that file a Form D, and listed ones known by another name than the one they file under. */
  registrants?: Record<string, string>;
  /** Private companies by the name investment vehicles use for them, such as "Some Fund Elmhollow Fuel LLC". */
  offerings?: { text: string; entity: string }[];
  /** Listed companies with only these roles are skipped: their filings are rarely about this industry. */
  quietRoles?: string[];
  /** Exact phrases to look for in the Federal Register, and the entity each one is about. */
  notices?: { agencies: string[]; phrases: { text: string; entity?: string }[] };
  /** Names as they appear on federal awards. */
  awards?: { entity: string; recipient: string }[];
}
