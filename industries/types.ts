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
export type LensGroup = 'upstream' | 'downstream' | 'backers' | 'holdings' | 'oversight' | 'partners' | 'people' | 'rivals' | 'ideas' | 'about';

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
    /** Kinds of deal, by `market_segment`, that concern some other product of the same company. */
    otherSegments?: string[];
    /** How to read the picture, where it could mislead. */
    note?: string;
    userRoles: string[];
    makerRoles: string[];
    makerTypes: string[];
    inputTypes: string[];
    allocationTypes: string[];
    buyerTypes: string[];
    labels: { user: string; maker: string; input: string; allocation: string; buyer: string };
  };
}

export interface OverviewConfig {
  headline: string;
  lead: string;
  /** Topic ids offered as filters over the chain. The page opens on the first. */
  topics: string[];
  /** Which capacity chart of the focus says how much of a topic runs today, by topic id. */
  capacity?: Record<string, string>;
  /** The unlisted companies of one topic, by the latest thing they achieved. */
  race?: { topic: string; title: string; note: string; /** Roles of those who buy what is raced for. A partnership with one of them is shown before there is an order. */ buyerRoles?: string[] };
  /** The country whose lead is measured at each step. */
  home?: { cc: string; name: string; people: string };
  /** Other countries to count on their own, in drawing order (at most two); everyone else is "Rest of world". */
  regions?: { name: string; ccs: string[]; note?: string }[];
  /** A figure on a step that holds the world total. Its largest holders are set against the count of companies. */
  world?: { stage: string; metric: string; noun: string };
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
  /** Stages that stand beside the chain and serve many of its steps, such as transport. */
  supportStages?: string[];
  /** What each step is, for the check that companies are at the right one. `words`: at least one of them has to be on file for whoever is there. */
  steps?: Record<string, { means: string; words?: string[] }>;
  /** Relationship types that place an entity in a stage. */
  stageLinkTypes: string[];

  /** Sub-groups for the "grouped by role" layout, first match wins. */
  companyGroups: [role: string, label: string][];

  edgeCategories: EdgeCategory[];
  /** Reads each relationship from both ends. Unlisted types fall back to partners. */
  lens: Record<string, { out: LensGroup; in: LensGroup }>;

  focus?: FocusConfig;

  topics: (kb: KnowledgeBase) => TopicDef[];
  /** Topic opened from a stage or demand lane. */
  laneTopic?: Record<string, string>;

  /** The overview page. Every part is optional: without it the page uses the headline, the first topics and no race. */
  overview?: OverviewConfig;

  /** Searches the automatic research makes every day. The companies in the data are searched for besides these. */
  research?: { queries: string[] };
  /** What counts as a complete company, besides what every company needs. */
  coverage?: CoverageConfig;
}

/** A fact the players of one step need. `entity` is the player, then the plants, designs and projects it holds. */
export interface Need { id: string; label: string; has: (held: Entity[], rels: Relationship[]) => boolean }
export interface CoverageConfig {
  /** By step id. */
  needs: Record<string, Need[]>;
  /** The step whose players must be able to name someone at every step before it. */
  end: string;
  /** Steps that do the same job for different players: having one of them is enough. */
  either?: { name: string; steps: string[] };
  /** Steps a supply line may lack without being broken. */
  optional?: string[];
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
  /** What has been looked for, where, and what came of it. */
  coverage?: Coverage;
  /** Careers read from public profiles, by person id. */
  profiles?: Record<string, PersonProfile>;
  /** Recent headlines, by whom they are about. The automatic research adds to them. */
  news?: NewsItem[];
  /** Example questions on the Ask page. */
  askExamples?: string[];
}

export interface NewsItem {
  /** The day it was published. */
  date: string; title: string; url: string; publisher: string;
  about: string[];
  /** What happened, in one plain line. Without it the headline is shown. */
  point?: string;
  /** What it could mean for others, each a reading of what is on file. */
  so?: string[];
  /** Big enough for the overview page. */
  top?: boolean;
}

/** What a person's own public profile says about their career. `id` is the organisation, if it is in the data. */
export interface PersonProfile {
  url: string;
  /** When the profile was read. */
  read: string | null;
  jobs: { org: string; id: string | null; title: string | null; from: string | null; to: string | null; now: boolean }[];
  education: { school: string; degree: string | null; from: string | null; to: string | null }[];
}

/** A list of names somebody else keeps, or one made without looking at the data. Comparing it with the data shows who is missing. */
export interface NameList {
  id: string; name: string; publisher: string; url: string | null; as_of: string;
  /** `outside`: a published list. `blind`: made by someone who had not seen the data. `read`: names met in pages the data cites. */
  kind: 'outside' | 'blind' | 'read';
  /** A step id. */
  step: string;
  whole: boolean; read_at: string;
  /** How many of its names were not in the data when it was read. */
  fresh: number;
  names: string[];
}
/** What was decided about a name. `same` and `part_of` point at an entry in the data; `out` says why it has none. */
export interface Verdict { is: 'same' | 'part_of' | 'out'; entity?: string; note?: string }
export interface Total { step: string; what: string; unit: string; year: string; world: number; url: string; by: { name: string; value: number }[] }
export interface Coverage {
  /** By entity id: when it was last searched for, and what was not found (with where was looked) or does not apply (with why). */
  checked: Record<string, { at: string; none?: Record<string, string>; na?: Record<string, string> }>;
  lists: NameList[];
  verdicts: Record<string, Verdict>;
  totals: Total[];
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
