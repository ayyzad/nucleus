/**
 * Facts that a program reads out of articles: the view research.shown_findings, which holds only those that passed the last check.
 * There will be many, so they are read and kept by month. A month that is over is read once and then never again.
 */
import { readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { sql } from '@/lib/updates/pg';

export interface Origin { url: string; site: string; title: string; quote?: string; /** Empty until it was looked at. A copy is no second source. */ role?: 'official' | 'own_reporting' | 'copy'; /** Where a copy comes from. */ origin?: string }
export interface Found {
  id: string; kind: string; says: string; /** The day its first article came out. */ on: string;
  who?: string; who_id?: string; themes: string[]; disputed?: boolean;
  /** How well it is sourced, and why in one sentence. Empty until it was looked at. */ sourcing?: 'official' | 'confirmed' | 'one_source' | 'opinion'; why?: string;
  /** The belief, idea or forecast it speaks to, as belief/oil, and on which side. */ about?: string; side?: 'same' | 'opposite';
  /** The articles it stands in, the first one first. */ from: Origin[];
}
/** One month and what stands for its version: another stamp as soon as one fact in it is different. */
export interface Month { month: string; n: number; stamp: string }
export interface FoundStore { held: () => Promise<Month[]>; read: (month: string) => Promise<Found[]> }

const ON = 'coalesce(f.news_on, f.found_on)';
export function foundTable(url: string): FoundStore {
  const db = sql(url);
  return {
    // the database sums up each month itself, so asking takes a few letters out of it and not the facts
    held: async () => (await db.quiet<Month>(`select to_char(${ON}, 'YYYY-MM') as month, count(*)::int as n, md5(string_agg(md5(f::text), '' order by f.id)) as stamp from research.shown_findings f where ${ON} is not null group by 1 order by 1 desc`)) ?? [],
    read: async month => (await db.query<Record<string, unknown>>(
      `select f.id, f.kind, f.sentence as says, to_char(${ON}, 'YYYY-MM-DD') as "on", f.who, f.who_id, coalesce(f.themes, '{}') as themes, case when f.state = 'disputed' then true end as disputed, f.used_as as about, f.side, f.sourcing, f.sourcing_why as why,
        (select coalesce(json_agg(json_strip_nulls(json_build_object('url', a.url, 'site', a.site, 'title', a.title, 'quote', s.quote, 'role', s.role, 'origin', s.origin)) order by s.is_first desc, s.article_id), '[]') from research.finding_sources s join research.articles a on a.id = s.article_id where s.finding_id = f.id) as "from"
      from research.shown_findings f where ${ON} >= ($1 || '-01')::date and ${ON} < ($1 || '-01')::date + interval '1 month' order by ${ON} desc, f.id`, [month],
    )).map(r => Object.fromEntries(Object.entries(r).filter(([, v]) => v !== null)) as unknown as Found),
  };
}

/** Without a database: a file of your own, or the made-up sample as long as the research is the sample too. */
export function foundFiles(root = process.cwd()): FoundStore {
  const at = (...p: string[]) => join(/*turbopackIgnore: true*/ root, ...p), seen = (f: string) => stat(f).then(s => `${s.mtimeMs}:${s.size}`, () => null);
  const own = at('data', 'desk', 'findings.json'), made = at('sample', 'desk', 'findings.json'), research = at('data', 'desk', 'research.json');
  const file = async () => { const mine = await seen(own); if (mine) return [own, mine]; const v = await seen(research) ? null : await seen(made); return v ? [made, v] : null; };
  const all = async (): Promise<Found[]> => { const f = await file(); return f ? (JSON.parse(await readFile(f[0], 'utf8')) as Found[]).sort((a, b) => b.on.localeCompare(a.on) || a.id.localeCompare(b.id)) : []; };
  return {
    async held() { const f = await file(), n = new Map<string, number>(); for (const i of await all()) n.set(i.on.slice(0, 7), (n.get(i.on.slice(0, 7)) ?? 0) + 1); return [...n].map(([month, count]) => ({ month, n: count, stamp: f![1] })); },
    read: async month => (await all()).filter(f => f.on.startsWith(month)),
  };
}
export const getFound = (env: NodeJS.ProcessEnv = process.env): FoundStore => (env.DATABASE_URL ? foundTable(env.DATABASE_URL) : foundFiles());
