/**
 * Research that is not about one industry: ideas and the evidence for them, the needs and companies they come from,
 * what was tested, and the numbers and news we follow. One file in parts, so one part can be loaded without the others.
 * The format is in schemas/desk.schema.json.
 */
import type { LensGroup } from '@/industries/types';
import type { Confidence, Modality } from '@/lib/types';

/** Where something was read, and the words on that page. */
export interface Src { url: string; quote?: string }

export type ThingType = 'company' | 'topic' | 'person' | 'agency' | 'program' | 'law' | 'country' | 'facility';
/** Anything the research links: a company, something the world needs, a law. */
export interface Thing { id: string; name: string; type: ThingType; ticker?: string; about?: string; src?: Src[] }
export interface Tie { from: string; type: string; to: string; state: Modality; conf: Confidence; note?: string; usd?: number; start?: string; end?: string; src?: Src[] }
/** How a link reads from each end, its colour, and where it goes in a picture of either end. */
export interface Verb { say: string; back: string; cat: string; out: LensGroup; in: LensGroup }
export interface World { verbs: Record<string, Verb>; things: Thing[]; ties: Tie[] }

/** One checked statement. `event`: something that happened. `market`: what investors or analysts think. */
export interface Fact { id: string; text: string; kind: 'fact' | 'event' | 'market'; /** The day it happened, or the day we read it. It may stop at the month. */ on: string; field?: string; about: string[]; src: Src[]; /** We worked it out ourselves from other figures. */ sum?: boolean }

export type Verdict = 'candidate' | 'watch' | 'rejected';
export interface Idea {
  id: string; title: string; verdict: Verdict; since: string; claim: string;
  company?: string; name?: string; ticker?: string; price?: { at: number; on: string; currency: string };
  /** Facts, by id. */
  for: string[]; against: string[]; market: string[];
  /** Most of the market already believes it. */
  agreed?: boolean;
  /** What the price asks for, in words. */
  worth?: string; leader?: { name: string; grade: string; why?: string };
  /** Checks it did not pass. */
  held?: string[];
  breaks: { what: string; by: string }[]; act: string[]; asks: { q: string; a: string }[];
  next?: { on: string; what: string; guess?: boolean; url?: string };
  /** The day the owner wants to have decided. In the file, but on no page: decisions are not made on the site. */
  decide?: string;
  needs: string[]; beliefs: string[]; lead?: string;
  /** What later news did to it. */
  since_then?: { on: string; how: 'helps' | 'hurts'; why: string }[];
}
/** A thread worth pulling: where an idea came from, or may still come from. */
export interface Lead { id: string; title: string; on: string; claim: string; fresh?: string; stand?: string; next?: string; need?: string; companies: string[]; for: string[]; against: string[]; market: string[] }
export interface Ideas { ideas: Idea[]; leads: Lead[] }

/** What events are doing to something the world needs. `pressed`: wanted more or supplied less. */
export interface Need {
  thing: string; way: 'pressed' | 'eased' | 'mixed'; score: number; causes: string[]; fields: string[]; headlines?: number; note?: string;
  events: { fact: string; way: 'presses' | 'eases'; how?: string }[];
}

/** What analysts expect of one company, and the growth its price already assumes. Shares, not percentages. */
export interface Outlook { thing: string; on: string; price?: number; target?: number; pe?: number; analysts?: number; sales?: number; eps?: number; eps_low?: number; eps_high?: number; moved?: number; needs_low?: number; needs_high?: number; src: Src[] }
export type Against = 'more' | 'less' | 'same' | 'cannot_tell';
/** Our reading of one question next to what analysts say and what the price assumes. */
export interface View { id: string; title: string; on: string; about: string[]; ours: string; analysts: Against; price: Against; strength: string; missing?: string; would_change?: string; facts: string[] }
export interface Market { outlooks: Outlook[]; views: View[] }

export interface Due { on: string; what: string; guess?: boolean; about: string[]; src?: Src[] }

export interface Bet { idea?: string; group: string; name: string; ticker?: string; said: string; theme: string; on: string; from: number; now: number; currency: string; change?: number; similar?: number; index?: number; state: string }
export interface Score {
  prices_to: string; verdict: string; rule: string; bets: number; finished: number; needed: number; wins: number; next?: { on: string; what: string };
  groups: { id: string; name: string; means: string; picks: number; bets: number; wins: number; change?: number; similar?: number }[]; picks: Bet[];
  /** How often a score this good would be found, for different amounts of skill. Percentages. */
  odds?: { bets: number; wins: number; chances: { skill: string; pct: number }[] }[];
}

export type Result = 'holds' | 'partly' | 'fails' | 'open';
export interface Study { id: string; title: string; group: string; on: string; result: Result; asked: string; answer: string; figures?: { v: string; l: string }[]; body?: string; page?: string }
export interface Method {
  id: string; name: string; topic: string; use: string; result?: Result; rule?: string; checks?: string[]; formulas: string[]; test?: string; traps?: string; code?: string; videos: string[]; further?: Src[];
}
/** A video by someone else: where it is and what it is about. Its words, captions and code belong to its maker, so the format has no place for them. */
export interface Video { id: string; title: string; on: string; url: string; seconds: number; topic: string; methods: string[] }

/** Numbers over time. Every series in one chart is in the same unit. */
export interface Chart { id: string; group: string; title: string; note?: string; unit: 'usd' | 'count' | 'sqft'; every: 'day' | 'month' | 'year'; series: { name: string; points: [on: string, v: number | null][] }[]; /** The last point is not complete yet. */ partial?: boolean; src: { name: string; url?: string }[] }
export interface Table { id: string; group: string; title: string; note?: string; cols: { name: string; unit?: 'usd' | 'count' | 'sqft' | 'date' }[]; rows: (string | number | null)[][]; src: { name: string; url?: string }[] }
export interface Numbers { on: string; charts: Chart[]; tables: Table[] }

export interface Story { title: string; url: string; site: string; /** How many sites carried it. */ sites?: number }
export interface News { topic: string; days: { on: string; all: number; about: number; top: Story[] }[]; papers: { on: string; title: string; url: string; paper: string }[] }

export type Standing = 'for' | 'against' | 'mixed' | 'early';
export type Found = 'holds' | 'partly' | 'changed' | 'unsupported';
/** Someone else's dated forecast, next to what the evidence says so far. Never our own view. */
export interface Call {
  id: string; n?: number; says: string; who: string; made: string; by: string; src: Src[];
  true_if: string; false_if: string; /** Parts that nobody outside can check. */ cannot?: string[];
  /** Our reading of the evidence so far. */
  standing: Standing; why: string; result: 'open' | 'came_true' | 'failed';
  about: string[]; for: string[]; against: string[];
  /** Statements inside it that we looked up. */
  checks: { fact: string; found: Found; how: string }[];
  /** What it would do to an idea or a belief of ours if it comes true. */
  would: { idea?: string; belief?: string; how: 'helps' | 'hurts'; why?: string }[];
}

/** A longer line of work with claims of its own, such as a paper. */
export interface Program { id: string; name: string; title: string; on: string; state: string; body?: string; claims: { says: string; result: Result; why: string; study?: string }[]; forecasts: { what: string; by: string; pct: number }[]; options?: { name: string; what: string }[]; pages: { title: string; url: string }[] }

export interface Belief { id: string; says: string; from?: string; standing: string; note?: string; wrong_if?: string; needs: string[] }
export interface Compass { picture?: string; principles: { id: string; says: string; how?: string }[]; beliefs: Belief[]; /** What we could not answer yet. */ questions: { id: string; ask: string; about: string[] }[] }

export interface Report { title: string; what: string; url: string; group: string }

/** Each key is a part. */
export interface Desk {
  about: { as_of: string; lead?: string; /** What the score of the needs is good for, as far as we tested it. */ needs?: string };
  world: World; facts: Fact[]; ideas: Ideas; needs: Need[]; market: Market; dates: Due[]; score: Score | null;
  studies: Study[]; methods: Method[]; videos: Video[]; numbers: Numbers; news: News; calls: Call[]; programs: Program[]; compass: Compass; reports: Report[];
}
export type Part = keyof Desk;
export const PARTS: Part[] = ['about', 'world', 'facts', 'ideas', 'needs', 'market', 'dates', 'score', 'studies', 'methods', 'videos', 'numbers', 'news', 'calls', 'programs', 'compass', 'reports'];
/** What a part holds before anything is loaded into it. */
export const EMPTY: Desk = {
  about: { as_of: '' }, world: { verbs: {}, things: [], ties: [] }, facts: [], ideas: { ideas: [], leads: [] }, needs: [], market: { outlooks: [], views: [] }, dates: [], score: null,
  studies: [], methods: [], videos: [], numbers: { on: '', charts: [], tables: [] }, news: { topic: '', days: [], papers: [] }, calls: [], programs: [], compass: { principles: [], beliefs: [], questions: [] }, reports: [],
};
