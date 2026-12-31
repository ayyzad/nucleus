/** The research with everything looked up once: what is known about each thing, and which dates come up. */
import type { Desk, Fact, Idea, Lead, Need, Outlook, Src, Thing, Tie, View } from './types';

/** One date ahead or behind: an event, or the check of an idea. */
export interface Dated { key: string; on: string; what: string; short?: string; guess: boolean; kind: 'event' | 'idea'; about: string[]; idea?: string; src: Src[] }

export interface DeskModel {
  d: Desk; sample: boolean; asOf: string;
  thing: Map<string, Thing>; fact: Map<string, Fact>; idea: Map<string, Idea>; lead: Map<string, Lead>; need: Map<string, Need>;
  /** By the thing they are about. */
  facts: Map<string, Fact[]>; ideas: Map<string, Idea[]>; leads: Map<string, Lead[]>; ties: Map<string, Tie[]>; views: Map<string, View[]>; outlook: Map<string, Outlook>;
  dates: Dated[];
}

const byKey = <T>(rows: T[], keys: (r: T) => string[]) => { const m = new Map<string, T[]>(); rows.forEach(r => new Set(keys(r)).forEach(k => { const at = m.get(k); if (at) at.push(r); else m.set(k, [r]); })); return m; };
const index = <T>(rows: T[], key: (r: T) => string) => new Map(rows.map(r => [key(r), r]));
const newest = <T extends { on: string }>(rows: T[]) => [...rows].sort((a, b) => b.on.localeCompare(a.on));

export function deskModel(d: Desk, sample = false): DeskModel {
  const { things, ties } = d.world, ideas = [...d.ideas.ideas].sort((a, b) => b.since.localeCompare(a.since));
  const dates: Dated[] = [
    ...d.dates.map((x, i) => ({ key: `d${i}`, on: x.on, what: x.what, short: x.short, guess: !!x.guess, kind: 'event' as const, about: x.about, src: x.src ?? [] })),
    ...ideas.filter(i => i.verdict !== 'rejected').flatMap(i => {
      const about = [i.company ?? i.id], src = i.next?.url ? [{ url: i.next.url }] : [];
      return i.next ? [{ key: `n:${i.id}`, on: i.next.on, what: i.next.what, short: i.next.short, guess: !!i.next.guess, kind: 'idea' as const, about, idea: i.id, src }] : [];
    }),
  ].sort((a, b) => a.on.localeCompare(b.on) || a.what.localeCompare(b.what));
  return {
    d, sample, asOf: d.about.as_of,
    thing: index(things, t => t.id), fact: index(d.facts, f => f.id), idea: index(ideas, i => i.id), lead: index(d.ideas.leads, l => l.id), need: index(d.needs, n => n.thing),
    facts: byKey(newest(d.facts), f => f.about), ideas: byKey(ideas, i => [...(i.company ? [i.company] : []), ...i.needs]), leads: byKey(d.ideas.leads, l => [...l.companies, ...(l.need ? [l.need] : [])]),
    ties: byKey(ties, t => [t.from, t.to]), views: byKey(d.market.views, v => v.about), outlook: index(d.market.outlooks, o => o.thing), dates,
  };
}

/** Pages on claude.ai stay closed to others until they are shared, so visitors get no links there. */
const shut = (url?: string) => !!url && hostOf(url) === 'claude.ai';
export const forVisitors = (d: Desk): Desk => ({
  ...d, reports: d.reports.filter(r => !shut(r.url)), studies: d.studies.map(({ page, ...s }) => (page && !shut(page) ? { ...s, page } : s)),
  programs: d.programs.map(p => ({ ...p, pages: p.pages.filter(x => !shut(x.url)) })), facts: d.facts.map(f => ({ ...f, src: f.src.filter(s => !shut(s.url)) })),
});

/** Not over yet on the day of the data. A date known only to the month counts until the month is over. */
export const ahead = (m: DeskModel, x: { on: string }) => x.on >= m.asOf.slice(0, x.on.length);
export const hostOf = (url: string) => { try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return url; } };
/** Text search over many words: every word has to be there. */
export const finder = (q: string) => { const words = q.toLowerCase().split(/\s+/).filter(Boolean); return (text: string) => { const t = text.toLowerCase(); return words.every(w => t.includes(w)); }; };
