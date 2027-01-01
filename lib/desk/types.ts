/**
 * Research that is not about one industry: ideas and the evidence for them, the needs and companies they come from,
 * what was tested, and the numbers and news we follow. One file in parts, so one part can be loaded without the others.
 * The format is in schemas/desk.schema.json.
 */
import type { LensGroup } from '@/industries/types';
import type { Confidence, Modality } from '@/lib/types';

/** Where something was read, and the words on that page. */
export interface Src { url: string; quote?: string }

/** How near an item is to each theme. main: what it is about. in: it belongs there too. also: it only touches it. */
export type Near = Record<string, 'main' | 'in' | 'also'>;
/** A broad field that groups many topics. The ones with the lowest `order` come first. */
export interface Theme { id: string; name: string; about?: string; order: number; /** Shown across the top. It holds the themes that name it in `in`, or its own items if none does. */ broad?: boolean; /** The broad theme it is a part of. */ in?: string; /** The day it appeared, for one that grew out of the data by itself. */ since?: string; /** Why it appeared. */ why?: string; /** What people buy that is affected by it, the strongest first. */ leads_to?: LeadsTo[] }
/** The way from a theme to something to invest in: what is affected, how, what shows it, who sells it, and what we make of it. */
export interface LeadsTo { thing: string; /** What happens to it, in the words for effects: Supply risk, Demand up. The strongest first. */ how: string[]; /** What shows it, the newest first. */ facts: string[]; companies: string[]; /** Ideas and leads. */ ideas: string[] }

export type ThingType = 'company' | 'topic' | 'person' | 'agency' | 'program' | 'law' | 'country' | 'facility';
/** Anything the research links: a company, something the world needs, a law. */
export interface Thing { id: string; name: string; type: ThingType; /** What sort of place it is, such as a copper mine or a city. */ kind?: string; lat?: number; lon?: number; /** Whether the point is the site itself or only near it. */ spot?: 'exact' | 'approximate'; /** Where the point was read. */ spot_src?: string; ticker?: string; about?: string; /** Its own website. */ site?: string; src?: Src[]; themes?: Near; }
export interface Tie { from: string; type: string; to: string; state: Modality; conf: Confidence; note?: string; usd?: number; start?: string; end?: string; src?: Src[] }
/** How a link reads from each end, its colour, and where it goes in a picture of either end. */
export interface Verb { say: string; back: string; cat: string; out: LensGroup; in: LensGroup; /** The same in the few words that fit beside a badge, from each end. */ short?: [string, string]; /** The heading over what it leads to, from each end, with {name} for the item it starts at. */ heads?: [string, string] }
export interface World { verbs: Record<string, Verb>; things: Thing[]; ties: Tie[] }

/** One checked statement. `event`: something that happened. `market`: what investors or analysts think. */
export interface Fact { id: string; text: string; kind: 'fact' | 'event' | 'market'; /** The day it happened, or the day we read it. It may stop at the month. */ on: string; field?: string; about: string[]; src: Src[]; /** We worked it out ourselves from other figures. */ sum?: boolean; /** A few words that make sense alone. */ title?: string; /** What is behind it, where several events share it. */ cause?: string; themes?: Near; /** Companies it is good or bad for as an investment. */ bullish?: string[]; bearish?: string[]; /** What it does to topics that have no signal of their own. Those with one keep it in `Need`. */ does?: { thing: string; way: 'presses' | 'eases'; how?: string }[] }

export type Verdict = 'candidate' | 'watch' | 'rejected';
export interface Idea {
  id: string; title: string; /** A few words, for a badge. Leads, dates and beliefs have one too. */ short?: string; verdict: Verdict; since: string; claim: string;
  company?: string; name?: string; ticker?: string; price?: { at: number; on: string; currency: string };
  /** Facts, by id. */
  for: string[]; against: string[]; market: string[];
  /** Facts about the claim in the title. `for` and `against` are about the stock, if there is one. */
  supports?: string[]; contradicts?: string[];
  /** Most of the market already believes it. */
  agreed?: boolean;
  /** What the price asks for, in words. */
  worth?: string; leader?: { name: string; grade: string; why?: string };
  /** Checks it did not pass. */
  held?: string[];
  breaks: { what: string; by: string }[]; act: string[]; asks: { q: string; a: string }[];
  next?: { on: string; what: string; /** What fits in a badge. */ short?: string; guess?: boolean; url?: string };
  /** The day the owner wants to have decided. In the file, but on no page: decisions are not made on the site. */
  decide?: string;
  needs: string[]; beliefs: string[]; lead?: string;
  /** What later news did to it. */
  since_then?: { on: string; how: 'helps' | 'hurts'; why: string }[];
  themes?: Near;
}
/** A thread worth pulling: where an idea came from, or may still come from. */
export interface Lead { id: string; title: string; short?: string; on: string; claim: string; fresh?: string; stand?: string; next?: string; need?: string; companies: string[]; for: string[]; against: string[]; market: string[]; themes?: Near }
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

export interface Due { on: string; what: string; short?: string; guess?: boolean; about: string[]; src?: Src[]; themes?: Near; }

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
  id: string; n?: number; says: string; short?: string; who: string; made: string; by: string; src: Src[];
  true_if: string; false_if: string; /** Parts that nobody outside can check. */ cannot?: string[];
  /** Our reading of the evidence so far. */
  standing: Standing; why: string; result: 'open' | 'came_true' | 'failed';
  about: string[]; for: string[]; against: string[];
  /** Statements inside it that we looked up. */
  checks: { fact: string; found: Found; how: string }[];
  /** What it would do to an idea or a belief of ours if it comes true. */
  would: { idea?: string; belief?: string; how: 'helps' | 'hurts'; why?: string }[];
  themes?: Near;
}

/** A longer line of work with claims of its own, such as a paper. */
export interface Program { id: string; name: string; title: string; on: string; state: string; body?: string; claims: { says: string; result: Result; why: string; study?: string }[]; forecasts: { what: string; by: string; pct: number }[]; options?: { name: string; what: string }[]; pages: { title: string; url: string }[] }

export interface Belief { id: string; says: string; from?: string; standing: string; note?: string; wrong_if?: string; needs: string[] }
export interface Compass { picture?: string; principles: { id: string; says: string; how?: string }[]; beliefs: Belief[]; /** What we could not answer yet. */ questions: { id: string; ask: string; about: string[] }[] }

/** What the numbers say about a belief. The words of the belief are in `compass`, except for an opinion that only people share. */
export interface Grade {
  id: string; says: string; short?: string; /** People share it, and no numbers were looked up. */ opinion?: boolean;
  /** Missing while it is not tested. */
  grade?: 'strong' | 'building' | 'thin'; answer?: string; wrong_if?: string;
  /** People who agree although one would not expect it. */
  unlikely?: string; /** The first person we found saying it. */ first?: string;
  /** Each question with the bar that was set before the numbers were looked up. */
  parts: { asks: string; bar?: string; got: 'yes' | 'no' | 'unknown'; why?: string; facts: string[] }[];
  for: string[]; against: string[]; /** Beliefs it is built from. */ from: string[]; themes?: Near;
  /** What else takes a side. Quotes and facts have their own places. */ takes?: Take[];
  /** What the two sides disagree about, and what would settle it. */ question?: string; settles?: string; state?: 'open' | 'settled'; settled_on?: string; /** The fact that settled it. */ settled_by?: string;
  /** Missing while too little is known to say. */ stand?: 'agreed' | 'contested';
}
/** A forecast, an idea, another belief, or a fact that only reports what someone expects in `on`, or else a sentence with its source, and whose it is. Between two beliefs it holds both ways. */
export interface Take { side: 'agree' | 'disagree'; on?: string; says?: string; by?: string; why?: string; src?: Src[] }
/** A person's work, never their private life. */
export interface Profile { id: string; role?: string; /** What they gain if they are right. */ stake?: string; background?: string[]; /** Places of work that are not in `world`. */ at?: { name: string; about?: string; past?: boolean }[]; src?: Src[] }
export type Turned = 'right' | 'wrong' | 'mixed' | 'late' | 'open';
/** Someone's exact words. */
export interface Quote {
  id: string; who: string; words: string; on: string; /** The day it was seen in the news, because the day it was said is not known. */ seen?: boolean; where?: string;
  gains: 'yes' | 'no' | 'unclear'; outlets?: number; /** How it turned out, if it said what would happen. */ turned?: Turned;
  changed?: { fact: string; how: string }; checked?: { fact: string; how: string };
  about: string[]; sides: { belief: string; side: 'agree' | 'disagree'; why?: string }[]; src: Src[]; themes?: Near;
}
export interface Voices { people: Profile[]; quotes: Quote[] }

export interface Report { title: string; what: string; url: string; group: string }

/** One piece of news behind a brief, in one line. */
export interface Note {
  title: string; /** Only in briefs without a text of their own. */ say?: string;
  /** What it concerns: ids of ideas, leads, beliefs, forecasts and things. */ on: string[];
  /** The facts it was written from. */ facts: string[];
}
/** One subject in the text of a brief. */
export interface Passage { head: string; say: string; /** What it may mean. A reading, never a fact. */ reading?: string; /** Words of the text that lead somewhere. */ links?: PassageLink[] }
/** Leads to an item or fact of ours, or to a page elsewhere. */
export interface PassageLink { words: string; to?: string; url?: string }
/** A text cut up at its links. Each link stands where its words come first; words that are not there are no link. */
export function linked(text: string, links: PassageLink[] = []): (string | PassageLink)[] {
  const spots = links.map(l => ({ l, at: text.indexOf(l.words) })).filter(o => o.at >= 0).sort((a, b) => a.at - b.at || b.l.words.length - a.l.words.length), out: (string | PassageLink)[] = [];
  let end = 0;
  for (const { l, at } of spots) if (at >= end) { if (at > end) out.push(text.slice(end, at)); out.push(l); end = at + l.words.length; }
  return end < text.length ? [...out, text.slice(end)] : out;
}
/** The news of a day in at most BRIEF_WORDS words. */
export interface Brief { on: string; /** The day the news is from, where that is not the day of the brief. */ news?: string; title: string; lead?: string; /** The brief itself, to be read from top to bottom. */ text?: Passage[]; /** Changes in what was followed already. */ updates: Note[]; /** Seen for the first time. */ fresh: Note[] }
export const BRIEF_WORDS = 500;
/** What there is to read. The first briefs had no text, only a sentence or two for each piece of news. */
export const textOf = (b: Brief): Passage[] => b.text ?? [...b.updates, ...b.fresh].flatMap(n => (n.say ? [{ head: n.title, say: n.say }] : []));
export const wordsIn = (b: Brief) => [b.title, b.lead ?? '', ...textOf(b).flatMap(p => [p.head, p.say, p.reading ?? ''])].join(' ').split(/\s+/).filter(Boolean).length;

/** Each key is a part. */
export interface Desk {
  about: { as_of: string; lead?: string; /** What the score of the needs is good for, as far as we tested it. */ needs?: string };
  world: World; facts: Fact[]; ideas: Ideas; needs: Need[]; market: Market; dates: Due[]; score: Score | null;
  studies: Study[]; methods: Method[]; videos: Video[]; numbers: Numbers; news: News; calls: Call[]; programs: Program[]; compass: Compass; reports: Report[];
  themes: Theme[]; grades: Grade[]; voices: Voices; briefs: Brief[];
}
export type Part = keyof Desk;
export const PARTS: Part[] = ['about', 'world', 'facts', 'ideas', 'needs', 'market', 'dates', 'score', 'studies', 'methods', 'videos', 'numbers', 'news', 'calls', 'programs', 'compass', 'reports', 'themes', 'grades', 'voices', 'briefs'];
/** What a part holds before anything is loaded into it. */
export const EMPTY: Desk = {
  about: { as_of: '' }, world: { verbs: {}, things: [], ties: [] }, facts: [], ideas: { ideas: [], leads: [] }, needs: [], market: { outlooks: [], views: [] }, dates: [], score: null,
  studies: [], methods: [], videos: [], numbers: { on: '', charts: [], tables: [] }, news: { topic: '', days: [], papers: [] }, calls: [], programs: [], compass: { principles: [], beliefs: [], questions: [] }, reports: [], themes: [], grades: [], voices: { people: [], quotes: [] }, briefs: [],
};
