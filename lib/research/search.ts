/** Finding pages. Exa does it when its key is set, because it reads for meaning and dates; Firecrawl's search stands in when only that key is there. */
import { resting } from '@/lib/updates/gaps';
import type { Industry } from '@/industries/types';
import { missing } from './chain';
import { site } from './confirm';
import type { Inbox, Signal } from '@/lib/updates/types';

export interface Query { /** Where the inbox notes when this was last asked. */ key: string; text: string; since: string; news: boolean }
export interface Found { url: string; title: string; date: string | null; excerpt: string }
export type Search = (q: Query) => Promise<Found[]>;

export const researchKeys = (env: NodeJS.ProcessEnv = process.env) => ({ exa: env.EXA_API_KEY || null, firecrawl: env.FIRECRAWL_API_KEY || null });
export const day = (iso: string, shift = 0) => new Date(Date.parse(iso) + shift * 86_400_000).toISOString().slice(0, 10);
/** The first look goes back two weeks. After that, to a few days before the last one, because pages get indexed late. */
const FIRST = 14, OVERLAP = 3;
/** Contracts run for decades, so each day a few companies are searched for old deals too, those looked at longest ago first. */
const BACK = 2, GAPS = 5, CHAIN = 4, CONFIRM = 4, AGAIN = 7, LONG_AGO = '2005-01-01';

/** What the gap check found missing, best-connected companies first. Each is asked once, then rests. */
export function wanted(ind: Industry, today: string): (Signal & { search: string })[] {
  const deg = new Map<string, number>();
  ind.kb.relationships.forEach(r => [r.from_id, r.to_id].forEach(x => deg.set(x, (deg.get(x) ?? 0) + 1)));
  return ind.inbox.signals.filter((s): s is Signal & { search: string } => s.check === 'gaps' && !!s.search && !resting(ind.inbox, s.id, today)).sort((a, b) => (deg.get(b.entity ?? '') ?? 0) - (deg.get(a.entity ?? '') ?? 0)).slice(0, GAPS);
}

/** One thing the second job of the day looks for: what to search, and the question the page has to answer. */
export interface Lookup { query: Query; question: string; /** Other notes this search settles too. */ also: string[]; /** The site that said it first. Only another one can confirm it. */ besides?: string }
/** News that waits for a second source, then holes in the supply lines, then what the gap check found missing. */
export function lookups(ind: Industry, today: string): Lookup[] {
  const name = new Map(ind.kb.entities.map(e => [e.id, e.name])), sector = ind.sector.toLowerCase(), short = (id: string) => (name.get(id) ?? id).replace(/\s*\([^)]*\)/g, '');
  const at = (id: string) => ind.inbox.cursors[`confirm:${id}`] ?? '';
  const confirm = ind.inbox.held.filter(h => h.confirm && (!at(h.id) || day(at(h.id), AGAIN) <= today)).sort((a, b) => at(a.id).localeCompare(at(b.id)) || a.at.localeCompare(b.at)).slice(0, CONFIRM)
    .map((h): Lookup => ({ query: { key: `confirm:${h.id}`, text: h.confirm!.search, news: true, since: day(h.at, -FIRST) }, besides: site(h.confirm!.url), also: [], question: `Is this true? Only ${site(h.confirm!.url)} says so yet. Best is the company's own site, its press release or a regulator, then a report of someone's own that does not repeat ${site(h.confirm!.url)}: ${h.confirm!.what}` }));
  const chain = missing(ind, today).slice(0, CHAIN).map((x): Lookup => {
    const who = short(x.entity), step = x.step?.toLowerCase();
    return { also: [`gap:gaps:${x.entity}:${x.side}`], query: { key: x.key, news: false, since: LONG_AGO, text: x.side === 'suppliers' ? `${who} ${sector}: named supplier${step ? ` for ${step}` : ''}, supply contract or agreement` : `${who} ${sector}: named customer${step ? ` in ${step}` : ''}, order, supply or offtake contract` },
      question: x.side === 'suppliers' ? `Who supplies ${who}?${x.step ? ` Its supply line stops before "${x.step}": nobody on file does that step for it.` : ' No supplier is on file.'} Look for a named supplier and what it delivers.` : `Who buys from ${who}?${x.step ? ` Its supply line stops before "${x.step}": nobody on file at that step takes what it makes.` : ' No customer is on file.'} Look for a named customer and what it takes.` };
  });
  const taken = new Set(chain.flatMap(c => c.also));
  const gaps = wanted(ind, today).filter(s => !taken.has(`gap:${s.id}`)).map((s): Lookup => ({ query: { key: `gap:${s.id}`, text: s.search, news: false, since: LONG_AGO }, also: [], question: `${name.get(s.entity ?? '') ?? ''}. ${s.title}. ${s.detail ?? ''}` }));
  return [...confirm, ...chain, ...gaps];
}

/** Today's searches: the standing topics, and the companies that have waited longest, so all of them get a turn within a week. */
export function queries(ind: Industry, today: string, o: { about?: string[]; gaps?: boolean } = {}): Query[] {
  if (o.gaps) return lookups(ind, today).map(l => l.query);
  const { kb, inbox: { cursors } } = ind, sector = ind.sector.toLowerCase();
  const make = (key: string, text: string, news: boolean): Query => ({ key, text, news, since: cursors[key] ? day(cursors[key], -OVERLAP) : day(today, -FIRST) });
  const deg = new Map<string, number>();
  kb.relationships.forEach(r => [r.from_id, r.to_id].forEach(x => deg.set(x, (deg.get(x) ?? 0) + 1)));
  const company = (e: { id: string; name: string }) => make(`find:${e.id}`, `${e.name.replace(/\s*\([^)]*\)/g, '')} ${sector}: funding, contract, license, milestone or leadership news`, true);
  if (o.about?.length) return kb.entities.filter(e => o.about!.includes(e.id)).map(company);
  const companies = kb.entities.filter(e => e.entity_type === 'company'), last = (id: string) => cursors[`find:${id}`] ?? '';
  const turn = companies.sort((a, b) => last(a.id).localeCompare(last(b.id)) || (deg.get(b.id) ?? 0) - (deg.get(a.id) ?? 0)).slice(0, Math.ceil(companies.length / 7));
  const topics = [...(ind.research?.queries ?? [`${sector} industry: funding round, contract, acquisition or new plant`]), ...(ind.picks.research?.queries ?? [])];
  const deal = (e: { id: string; name: string }): Query => ({ key: `deals:${e.id}`, text: `${e.name.replace(/\s*\([^)]*\)/g, '')} ${sector}: long-term supply contract, named customer or named supplier`, news: false, since: LONG_AGO });
  const looked = (id: string) => cursors[`deals:${id}`] ?? ind.picks.coverage?.checked[id]?.at ?? '';
  const back = kb.entities.filter(e => e.entity_type === 'company').sort((a, b) => looked(a.id).localeCompare(looked(b.id)) || (deg.get(b.id) ?? 0) - (deg.get(a.id) ?? 0)).slice(0, BACK);
  return [...topics.map(t => make(`find:topic:${t.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 80)}`, t, false)), ...turn.map(company), ...back.map(deal)];
}

const wait = (ms: number) => new Promise(r => setTimeout(r, ms));
/** One call to either service. Busy and broken answers are tried again; a refusal is explained in words. */
export async function post(service: 'Exa' | 'Firecrawl', url: string, headers: Record<string, string>, body: object, ms: number, signal?: AbortSignal): Promise<Record<string, unknown>> {
  for (let i = 0; ; i++) {
    let why: string;
    try {
      const limit = AbortSignal.timeout(ms), res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body), signal: signal ? AbortSignal.any([limit, signal]) : limit });
      if (res.ok) return await res.json() as Record<string, unknown>;
      const said = await res.json().catch(() => null) as { error?: string } | null;
      why = res.status === 401 || res.status === 403 ? `${service} refused the key. Check ${service.toUpperCase()}_API_KEY.` : res.status === 402 ? `The ${service} account is out of credits.` : `${service} answered ${res.status}${said?.error ? `: ${String(said.error).slice(0, 160)}` : ''}`;
      if (res.status < 500 && res.status !== 429) throw Object.assign(new Error(why), { final: true });
    } catch (e) {
      if ((e as { final?: boolean }).final || signal?.aborted) throw e;
      why = `${service}: ${(e as Error).message}`;
    }
    if (i >= 2) throw new Error(why);
    await wait(1500 * 2 ** i);
  }
}

const text = (x: unknown) => (typeof x === 'string' ? x : '');
export const exaSearch = (key: string): Search => async q => {
  const r = await post('Exa', 'https://api.exa.ai/search', { 'x-api-key': key }, { query: q.text, type: 'auto', numResults: 10, startPublishedDate: `${q.since}T00:00:00.000Z`, contents: { highlights: { maxCharacters: 600 } }, ...(q.news ? { category: 'news' } : {}) }, 30_000);
  return ((r.results ?? []) as Record<string, unknown>[]).map(x => ({ url: text(x.url), title: text(x.title), date: text(x.publishedDate).slice(0, 10) || null, excerpt: ((x.highlights ?? []) as string[]).join(' … ') }));
};
export const firecrawlSearch = (key: string): Search => async q => {
  const r = await post('Firecrawl', 'https://api.firecrawl.dev/v2/search', { authorization: `Bearer ${key}` }, { query: q.text.slice(0, 500), limit: 10, sources: ['web', 'news'], date: { from: q.since } }, 60_000);
  const d = (r.data ?? {}) as Record<string, Record<string, unknown>[] | undefined>;
  return [...(d.news ?? []), ...(d.web ?? [])].map(x => ({ url: text(x.url), title: text(x.title), date: null, excerpt: text(x.snippet) || text(x.description) }));
};
export function liveSearch(k = researchKeys()): Search | null {
  const exa = k.exa ? exaSearch(k.exa) : null, fire = k.firecrawl ? firecrawlSearch(k.firecrawl) : null;
  return exa && fire ? q => exa(q).catch(() => fire(q)) : exa ?? fire;
}

/** Notes when each search was made. A gap leaves the list once it has been searched for. */
export const asked = (inbox: Inbox, keys: string[], today: string): Inbox => ({ ...inbox, signals: inbox.signals.filter(s => !keys.includes(`gap:${s.id}`)), cursors: { ...inbox.cursors, ...Object.fromEntries(keys.map(k => [k, today])) } });
