/**
 * Automatic research, one run: find pages, choose the ones worth reading, take facts from each, check every fact, and
 * save what passes. The code decides each step; Claude is only asked the three questions in claude.ts. Every page is
 * finished and saved by itself, so a run that is cut short loses nothing and the next one carries on.
 */
import Anthropic from '@anthropic-ai/sdk';
import { join, type Industry, type IndustryConfig, type NewsItem, type Picks } from '@/industries/types';
import { ChangesetError, urlKey } from '@/lib/updates/apply';
import { addNews } from '@/lib/news';
import { quoteInText } from '@/lib/updates/quotes';
import { dryRun, save } from '@/lib/updates/save';
import { StaleError, type Snapshot, type Store } from '@/lib/updates/store';
import type { CheckRun, HeldChange, Inbox, Page, PageState } from '@/lib/updates/types';
import { Declined, draft, liveClaude, pick, SMALL, Spend, verify, type AskClaude } from './claude';
import { reference, subjects } from './context';
import { factsOf, only } from './facts';
import { openRouter, readerKey } from './openrouter';
import { liveOpen, type Open } from './page';
import { faults, sort, type Sorted } from './rules';
import { foundNobody } from './chain';
import { site } from './confirm';
import { asked, day, liveSearch, lookups, queries, researchKeys, type Found, type Search } from './search';
import { merge } from '@/lib/coverage';
import { host, knownSite, skipped, vetted } from './sites';

export const RESEARCH = 'research', LOOKUP = 'lookup';
/** How the day's budget is split between the news and what is looked up: second sources, supply lines and gaps. */
export const SHARE = { [RESEARCH]: 0.6, [LOOKUP]: 0.4 };
/** Days that news waits for a second source, and how many other pages on the same story are read for it right away. */
const PATIENCE = 30, SECOND = 2;
/** Results looked at in one run. What is over goes to the next. */
const MOST = 250, AT_ONCE = 8, TRIES = 3, STUCK = 15 * 60_000;
/** Days a page is remembered. Searches look back two weeks at most, so ones passed over can go sooner. */
const KEEP: Record<PageState, number> = { waiting: 14, reading: 14, skipped: 30, unreadable: 60, failed: 60, nothing: 180, saved: 180, held: 180 };
const RANK = { high: 1, medium: 2, low: 3 };

export interface Deps { search: Search | null; open: Open; ask: AskClaude; /** Who reads the pages, twice each, the next one stepping in when one fails. `ask` comes last, and checks every fact. */ readers?: AskClaude[]; spend: Spend; signal?: AbortSignal; say?: (line: string) => void }
export interface Options {
  /** Most this run may cost, in US cents. It stops starting pages before it gets there. */
  cents: number;
  /** Hold everything for a person. */
  review?: boolean;
  /** Search only for these entities. */
  about?: string[];
  /** Read these addresses and search for nothing. */
  urls?: string[];
  /** Most pages to read. */
  pages?: number;
  /** Search only for what the gap check found missing, and read only what that finds. */
  gaps?: boolean;
  /** After this moment no new page is started. */
  until?: number;
  /** After this moment no page is read a second time. */
  late?: number;
}
export interface PageReport { page: Page; saved: string[]; hold: { facts: string[]; why: string[] }[]; out: { text: string; why: string }[] }
export interface Report { searches: number; found: number; pages: PageReport[]; waiting: number; usd: number; errors: string[]; summary: string }

export const researchSettings = (env: NodeJS.ProcessEnv = process.env): Pick<Options, 'cents' | 'review'> => {
  const cents = env.RESEARCH_BUDGET_CENTS || '200', mode = env.RESEARCH_SAVE || 'auto';
  if (!/^[1-9]\d{0,5}$/.test(cents)) throw new Error('RESEARCH_BUDGET_CENTS must be a whole number of cents, such as 200.');
  if (mode !== 'auto' && mode !== 'review') throw new Error('RESEARCH_SAVE must be auto or review.');
  return { cents: Number(cents), review: mode === 'review' };
};
export const researchMissing = (env: NodeJS.ProcessEnv = process.env) => { const k = researchKeys(env); return k.exa || k.firecrawl ? null : 'Set EXA_API_KEY or FIRECRAWL_API_KEY, or both.'; };
export function liveDeps(signal?: AbortSignal): Deps { const spend = new Spend(), client = new Anthropic(), key = readerKey(); return { search: liveSearch(), open: liveOpen(), ask: liveClaude(client, spend, signal), readers: [...(key ? [openRouter(key, spend, signal)] : []), liveClaude(client, spend, signal, SMALL)], spend, signal }; }

/** The host ends a call after five minutes. A page takes up to two and a half, so none is started late, and whatever is left is cut off in time to put the page back. */
export const HOST_LIMIT = { start: 100_000, late: 170_000, end: 270_000 };
export const hostRun = (store: Store, cfg: IndustryConfig, begun = Date.now(), o: { gaps?: boolean; share?: number } = {}) => { const set = researchSettings(); return research(store, cfg, liveDeps(AbortSignal.timeout(Math.max(1, begun + HOST_LIMIT.end - Date.now()))), { ...set, cents: Math.max(1, Math.round(set.cents * (o.share ?? 1))), gaps: o.gaps, until: begun + HOST_LIMIT.start, late: begun + HOST_LIMIT.late }); };

const n = (x: number, one: string, many = `${one}s`) => `${x} ${x === 1 ? one : many}`;
async function lanes<T>(items: T[], width: number, fn: (x: T) => Promise<void>) { let i = 0; await Promise.all(Array.from({ length: Math.min(width, items.length) }, async () => { while (i < items.length) await fn(items[i++]); })); }
/** Nothing else in this run can work either: the key, the credit or the service itself. */
const hopeless = (e: unknown) => e instanceof Anthropic.APIError && (e.status === undefined || [401, 403, 429, 529].includes(e.status) || (e.status === 400 && /credit balance/i.test(e.message)) || e.status >= 500);
const words = (e: unknown) => (e instanceof Anthropic.AuthenticationError || /authentication method/i.test(String((e as Error)?.message)) ? 'Claude rejected the API key. Check ANTHROPIC_API_KEY.' : e instanceof Anthropic.APIError ? `Claude could not take the request (${e.status ?? 'no connection'}). ${e.message.slice(0, 200)}` : (e as Error)?.message ?? String(e));

const put = (inbox: Inbox, p: Page): Inbox => ({ ...inbox, pages: inbox.pages.map(x => (x.id === p.id ? p : x)) });
const tidy = (inbox: Inbox, today: string): Inbox => {
  const late = inbox.held.filter(h => h.confirm && h.at.slice(0, 10) < day(today, -PATIENCE)), held = inbox.held.filter(h => !late.includes(h)), open = new Set(held.map(h => h.page)), dropped = new Set(late.map(h => h.page)), ids = new Set(held.map(h => `confirm:${h.id}`));
  const pages = inbox.pages.map((p): Page => (dropped.has(p.id) ? { ...p, state: p.state === 'held' && !open.has(p.id) ? 'nothing' : p.state, note: `No second source turned up in ${PATIENCE} days, so what waited for one was left out. ${p.note ?? ''}`.trim().slice(0, 1200) } : p));
  return { ...inbox, held, cursors: Object.fromEntries(Object.entries(inbox.cursors).filter(([k]) => !k.startsWith('confirm:') || ids.has(k))), pages: pages.filter(p => open.has(p.id) || p.at.slice(0, 10) >= day(today, -KEEP[p.state])) };
};

/** New filings and notices the daily checks came across. Official pages, and finding them cost nothing. */
const leads = (inbox: Inbox, today: string): Found[] => inbox.signals.filter(s => s.url && ['filings', 'offerings', 'notices'].includes(s.check) && s.date >= day(today, -14)).map(s => ({ url: s.url!, title: s.title, date: s.date, excerpt: s.detail ?? '' }));

async function find(store: Store, cfg: IndustryConfig, ind: Industry, d: Deps, o: Options, now: string): Promise<{ searches: number; found: number; errors: string[]; questions?: string[]; chosen?: string[] }> {
  const today = now.slice(0, 10), errors: string[] = [], known = new Set([...Object.values(ind.kb.sources).flatMap(s => (s.url ? [urlKey(s.url)] : [])), ...ind.inbox.pages.flatMap(p => [p.id, ...p.also.map(urlKey)])]);
  const page = (f: Found, state: PageState, rank: number, note: string | null, also: string[] = []): Page => ({ id: urlKey(f.url), url: f.url, title: f.title.slice(0, 300) || f.url, found: now, at: now, state, note, rank, tries: 0, also });
  if (o.urls) {
    const add = o.urls.map(url => page({ url, title: url, date: null, excerpt: '' }, 'waiting', 0, null)), ids = new Set(add.map(p => p.id));
    await save(store, cfg, { origin: 'auto', message: 'Research: pages to read', inbox: old => ({ ...old, pages: [...add, ...old.pages.filter(p => !ids.has(p.id))] }) }, now);
    return { searches: 0, found: add.length, errors };
  }
  const looks = o.gaps ? lookups(ind, today) : [], questions = looks.map(l => l.question), qs = o.gaps ? looks.map(l => l.query) : queries(ind, today, o), got: (Found[] | null)[] = qs.map(() => null);
  if (d.search) await lanes(qs.map((_, i) => i), 6, async i => { if (!d.signal?.aborted) try { got[i] = await d.search!(qs[i]); } catch (e) { errors.push((e as Error).message); } });
  const fresh: Found[] = [], done: string[] = [], take = (f: Found) => { const k = urlKey(f.url); if (f.url && f.title && !known.has(k) && !skipped(f.url, ind.picks.research?.skip)) { known.add(k); fresh.push(f); } };
  // a page passed over before, because it only told a story a second time, is just what a second source looks like
  const read = new Set([...Object.values(ind.kb.sources).flatMap(s => (s.url ? [urlKey(s.url)] : [])), ...ind.inbox.pages.filter(p => p.state !== 'skipped').map(p => p.id)]);
  const second = (f: Found, besides: string) => { const k = urlKey(f.url); if (site(f.url) === besides || read.has(k)) return; read.add(k); known.delete(k); take(f); };
  if (!o.about && !o.gaps) leads(ind.inbox, today).forEach(take);
  // a search whose results did not fit is asked again next time
  qs.forEach((q, i) => { if (got[i] && fresh.length < MOST) { const l = looks[i]; got[i]!.forEach(f => (l?.besides ? second(f, l.besides) : take(f))); done.push(q.key, ...(l?.also ?? [])); } });
  const batch = fresh.slice(0, MOST + 10);
  d.say?.(`${n(done.length, 'search', 'searches')}, ${n(batch.length, 'new page')}`);
  const stories = batch.length ? await pick(d.ask, ind, batch, today, day(today, -30), questions) : [], chosen = new Set(stories.flatMap(s => [s.best, ...s.others]));
  // every question gets its first page before any gets a second
  const asker = new Map<string, number>(), turns = new Map<number, number>();
  if (o.gaps) qs.forEach((_, i) => got[i]?.forEach(f => { const k = urlKey(f.url); if (!asker.has(k)) asker.set(k, i); }));
  const turn = (f: Found) => { const q = asker.get(urlKey(f.url)) ?? -1, n = (turns.get(q) ?? 0) + 1; turns.set(q, n); return n; };
  const add = [...stories.map(s => page(batch[s.best], 'waiting', o.gaps ? turn(batch[s.best]) + Math.max(0, asker.get(urlKey(batch[s.best].url)) ?? 0) / 100 : RANK[s.value], s.what, s.others.map(i => batch[i].url))), ...batch.flatMap((f, i) => (chosen.has(i) ? [] : [page(f, 'skipped', 9, 'Passed over from its title and excerpt.')]))];
  // a recent story about somebody on file is news, whether or not a fact comes out of it. It shows without anyone looking at it first, so only
  // from sites already relied on, never in place of a story on file, and in the publisher's own words: what the model wrote may have been swayed by another result.
  // The model only says which of them matter most
  const base = vetted(ind.kb, ind.log.changes), shown = new Set((ind.picks.news ?? []).map(x => x.url)), news = stories.flatMap((s): NewsItem[] => { const f = batch[s.best], about = subjects(ind, f.title).slice(0, 6); return knownSite(base, f.url) && !shown.has(f.url) && f.date && f.date >= day(today, -45) && f.date <= today && about.length ? [{ date: f.date, title: f.title.slice(0, 300), url: f.url, publisher: host(f.url), about, ...(s.value === 'high' ? { top: true } : {}) }] : []; });
  d.say?.(`${n(stories.length, 'story', 'stories')} worth reading`);
  const nobody = o.gaps ? foundNobody(ind, today) : null;
  await save(store, cfg, { ...(news.length || nobody ? { picks: (old: Picks) => ({ ...old, ...(news.length ? { news: addNews(old.news ?? [], news) } : {}), ...(nobody ? { coverage: merge(old.coverage, { checked: nobody }) } : {}) }) } : {}), origin: 'auto', message: `Research: ${n(add.length, 'page')} found`, inbox: old => { const have = new Set(old.pages.filter(p => p.state !== 'skipped').map(p => p.id)), more = add.filter(p => !have.has(p.id)), ids = new Set(more.map(p => p.id)); return tidy(asked({ ...old, pages: [...more, ...old.pages.filter(p => !ids.has(p.id))] }, done, today), today); } }, now);
  return { searches: done.length, found: batch.length, errors: [...new Set(errors)], questions, chosen: add.filter(p => p.state === 'waiting').map(p => p.id) };
}

/** Whether a type of link says who supplies whom, whichever way round it is filed. */
const supplies = (cfg: IndustryConfig, type: string) => { const l = cfg.lens[type]; return !!l && [l.out, l.in].every(x => x === 'upstream' || x === 'downstream'); };
/** What waited for a second source and now has it. Its page is read once more if it had other things to say. */
function confirmed(inbox: Inbox, backed: Sorted['backed'], now: string, by: string): Inbox {
  if (!backed.length) return inbox;
  const again = new Map(backed.map(b => [b.id, b.again])), done = inbox.held.filter(h => again.has(h.id)), held = inbox.held.filter(h => !again.has(h.id));
  return { ...inbox, held, pages: inbox.pages.map(p => { const mine = done.filter(h => h.page === p.id); if (!mine.length) return p; const more = mine.some(h => again.get(h.id)); return { ...p, at: now, state: more ? 'waiting' as const : held.some(h => h.page === p.id) ? p.state : 'saved' as const, rank: more ? 1 : p.rank, tries: more ? 0 : p.tries, note: `Confirmed by ${by}. ${p.note ?? ''}`.trim().slice(0, 1200) }; }) };
}
/** Adds what waits for a second source, and puts other sites' pages on the same story next in line. */
function widen(inbox: Inbox, held: HeldChange[], page: Page, url: string, now: string): Inbox {
  const have = new Set(inbox.pages.map(p => p.id)), more = held.some(h => h.confirm) ? page.also.filter(u => site(u) !== site(url) && !have.has(urlKey(u))).slice(0, SECOND) : [];
  return { ...inbox, held: [...held, ...inbox.held], pages: [...more.map((u): Page => ({ id: urlKey(u), url: u, title: page.title, found: now, at: now, state: 'waiting', note: null, rank: 1, tries: 0, also: [] })), ...inbox.pages] };
}

/** Takes the next page for this run, or null when there is none. Two runs at once never get the same one. */
async function claim(store: Store, cfg: IndustryConfig, now: string, among: Set<string> | null, tried: Set<string>): Promise<Page | null> {
  let mine: Page | null = null;
  const free = (p: Page) => !tried.has(p.id) && (!among || among.has(p.id)) && (p.state === 'waiting' || (p.state === 'reading' && Date.parse(now) - Date.parse(p.at) > STUCK));
  if (!(await store.read(cfg)).inbox.pages.some(free)) return null;
  await save(store, cfg, { origin: 'auto', message: 'Research: reading a page', inbox: old => {
    const next = old.pages.filter(free).sort((a, b) => a.rank - b.rank || b.found.localeCompare(a.found))[0];
    mine = next ? { ...next, state: 'reading', at: now, tries: next.tries + 1 } : null;
    return mine ? put(old, mine) : old;
  } }, now);
  // a page that fails goes back in the line, but the same run would only fail on it the same way
  if (mine) tried.add((mine as Page).id);
  return mine;
}

/**
 * One page, start to finish. With `readers` it is read twice: the second time is only for what the first left out, and
 * sees the data as the first left it. Every reading ends in the same check, so a careless reader costs a fact, not an error.
 */
async function readOne(store: Store, cfg: IndustryConfig, d: Deps, o: Options, page: Page, ref: string, now: string, questions: string[], trouble: Set<string>): Promise<PageReport> {
  const none = async (state: PageState, note: string): Promise<PageReport> => { const r: PageReport = { page: { ...page, state, note: note.slice(0, 1200), at: now }, saved: [], hold: [], out: [] }; await save(store, cfg, { origin: 'auto', message: `Research: ${page.title}`.slice(0, 200), inbox: old => put(old, r.page) }); return r; };
  let url = page.url, read = await d.open(url, d.signal);
  for (const other of page.also) { if (read) break; url = other; read = await d.open(url, d.signal); }
  if (!read) return none('unreadable', 'The page could not be opened, or had no text to read.');
  // a page that turned out to be on another site is judged and cited as that one
  const real = read.url === undefined ? url : read.url; if (real && host(real) !== host(url)) url = real;
  const text = read, at = { url, title: page.title, questions }, had: string[] = [], sum: PageReport = { page, saved: [], hold: [], out: [] };
  let note = '', checking = false;
  const quoted = <T extends { sources: { quote: string; check?: string }[] }>(cs: T): T => ({ ...cs, sources: cs.sources.map(s => ({ ...s, check: quoteInText(text.text, s.quote) ? 'found' : 'missing' })) });

  const reading = async (ask: AskClaude): Promise<boolean> => {
    let snap: Snapshot = await store.read(cfg);
    const got = await draft(ask, join(cfg, snap), at, text, now.slice(0, 10), ref, (raw, last) => {
      const cs = quoted(raw), bad = last ? [] : faults(snap.kb, cs, text.text, now.slice(0, 10)), facts = factsOf(snap.kb, cs);
      // on the last try the facts whose words are missing are left out, and the rest still has to fit
      try { dryRun(cfg, snap, last ? only(cs, facts.filter(f => f.sources.every(s => s.check === 'found'))) : { ...cs, sources: cs.sources.map(s => ({ ...s, check: undefined })) }, 'auto', now); } catch (e) { if (!(e instanceof ChangesetError)) throw e; bad.push(...e.problems); }
      return [...new Set(bad)];
    }, had);
    note ||= got.note;
    if (!got.change) return false;
    const cs = quoted(got.change), facts = factsOf(snap.kb, cs);
    if (!facts.length) return false;
    checking = true;
    const verdicts = await verify(d.ask, join(cfg, snap), at, text, now.slice(0, 10), facts.map(f => ({ text: f.text, quotes: f.sources.map(s => s.quote) })));
    had.push(...facts.map(f => f.text));

    const judge = (s: Snapshot) => sort(s.kb, cs, verdicts, { url: real ?? '', review: o.review, changes: s.log.changes, date: text.date, today: now.slice(0, 10), backing: { waiting: s.inbox.held, text: text.text, supply: type => supplies(cfg, type) } });
    let r: Sorted = judge(snap);
    const finish = async (on?: string) => {
      const first = sum.hold.length, held = r.hold.map((h, i): HeldChange => ({ id: `${page.id}#${now.replace(/\D/g, '').slice(0, 14)}${first + i ? `-${first + i + 1}` : ''}`, at: now, page: page.id, change: h.change, why: h.why, ...(h.confirm ? { confirm: h.confirm } : {}) }));
      const saved = [...sum.saved, ...r.saved], hold = [...sum.hold, ...r.hold], out = [...sum.out, ...r.out], state: PageState = saved.length ? 'saved' : hold.length ? 'held' : 'nothing';
      const next: Page = { ...page, state, at: now, note: `${state === 'nothing' ? 'Nothing new was left after the checks.' : note}${out.length ? ` Left out: ${out.map(x => `${x.text.slice(0, 140)} (${x.why})`).join('; ')}` : ''}`.slice(0, 1200) };
      await save(store, cfg, { on, change: r.save ?? undefined, origin: 'auto', message: r.save ? undefined : `Research: ${page.title}`.slice(0, 200), inbox: old => widen(confirmed(put(old, next), r.backed, now, host(url)), held, page, url, now) });
      Object.assign(sum, { page: next, saved, hold, out });
    };
    // other pages are saved meanwhile, so the rules run on the very data the facts are written to, again if it has moved on
    for (let tries = 0; ; tries++) try { snap = await store.read(cfg); r = judge(snap); await finish(snap.version); break; }
    catch (e) {
      if (e instanceof StaleError && tries < 30) { await new Promise(x => setTimeout(x, 40 + 60 * Math.random() * Math.min(tries + 1, 8))); continue; }
      if (!(e instanceof ChangesetError)) throw e;
      const why = `It did not fit the data as it is now: ${e.problems[0]}`;
      r = { save: null, saved: [], backed: [], hold: o.review ? [{ change: cs, facts: facts.map(f => f.text), why: [why] }] : [], out: o.review ? r.out : [...r.out, ...r.saved.map(text => ({ text, why }))] };
      await finish(); break;
    }
    return true;
  };

  /** The first reader who can do it. Once its facts are being checked the reader is not to blame for what goes wrong. */
  const byAny = async (): Promise<boolean> => {
    for (const ask of d.readers ?? []) {
      checking = false;
      try { return await reading(ask); }
      catch (e) { if (checking || d.signal?.aborted) throw e; const why = words(e); if (/OpenRouter/.test(why)) trouble.add(why); d.say?.(`the next reader takes over: ${why}`); }
    }
    return reading(d.ask);
  };
  let any = await byAny();
  // what the first reading saved stays, whatever becomes of the second
  if (d.readers?.length && !(o.late && Date.now() > o.late)) try { any = (await byAny()) || any; } catch (e) { if (!any) throw e; d.say?.(`second reading failed: ${words(e)}`); }
  return any ? sum : none('nothing', note);
}

export async function research(store: Store, cfg: IndustryConfig, d: Deps, o: Options): Promise<Report> {
  const start = new Date().toISOString(), errors: string[] = [], pages: PageReport[] = [], clock = () => new Date().toISOString();
  const trouble = new Set<string>();
  let questions: string[] = [], chosen: string[] = [];
  let searches = 0, found = 0, stop: string | null = null, busy = 0;
  try { const f = await find(store, cfg, join(cfg, await store.read(cfg)), d, o, start); searches = f.searches; found = f.found; questions = f.questions ?? []; chosen = f.chosen ?? []; errors.push(...f.errors); }
  catch (e) { stop = words(e); errors.push(stop); }

  // the same words at the start of every request, so Claude reads them once and reuses them for the whole run
  const ref = reference((await store.read(cfg)).kb), among = o.urls ? new Set(o.urls.map(urlKey)) : o.gaps ? new Set(chosen) : null, most = o.pages ?? 100, tried = new Set<string>();
  let started = 0;
  /** What a page has cost so far this run, or a guess before the first is done. */
  const each = () => (pages.length ? Math.max(0.05, d.spend.usd / pages.length) : d.readers?.length ? 0.1 : 0.2);
  const room = () => !stop && started < most && !d.signal?.aborted && (!o.until || Date.now() < o.until) && (d.spend.usd + (busy + 1) * each()) * 100 <= o.cents;
  await Promise.all(Array.from({ length: AT_ONCE }, async () => {
    while (room()) {
      started++; busy++;
      let page: Page | null = null;
      try {
        page = await claim(store, cfg, clock(), among, tried);
        if (!page) return;
        d.say?.(`reading ${page.url}`);
        pages.push(await readOne(store, cfg, d, o, page, ref, clock(), questions, trouble));
      } catch (e) {
        const cut = !!d.signal?.aborted, down = hopeless(e) || /authentication method/i.test(String((e as Error)?.message)), why = cut ? 'The time was up.' : words(e);
        if (down && !cut) { stop ??= why; errors.push(why); }
        if (!page) { errors.push(why); return; }
        // a page is not to blame when the service is down, and gets another go
        const p: Page = { ...page, at: clock(), state: e instanceof Declined || (page.tries >= TRIES && !down) ? 'failed' : 'waiting', tries: down && !cut ? page.tries - 1 : page.tries, note: why.slice(0, 600) };
        await save(store, cfg, { origin: 'auto', message: `Research: ${p.title}`.slice(0, 200), inbox: old => put(old, p) });
        pages.push({ page: p, saved: [], hold: [], out: [] });
      } finally { busy--; }
    }
  }));

  const waiting = (await store.read(cfg)).inbox.pages.filter(p => p.state === 'waiting').length, saved = pages.reduce((s, p) => s + p.saved.length, 0), hold = pages.reduce((s, p) => s + p.hold.length, 0), done = pages.filter(p => p.page.state !== 'waiting').length;
  const summary = `${o.urls ? '' : `${n(searches, 'search', 'searches')}, ${n(found, 'new page')}. `}${n(done, 'page')} read: ${n(saved, 'fact')} added${hold ? `, ${n(hold, 'item')} waiting for ${o.review ? 'you' : 'a second source'}` : ''}.${waiting ? ` ${n(waiting, 'page')} left for the next run.` : ''}`;
  const job = o.gaps ? LOOKUP : RESEARCH, run: CheckRun = { check: job, at: start, ok: !errors.length, found: saved, error: errors.length ? [...new Set(errors)].join(' ').slice(0, 600) : null, note: `${summary} AI cost $${d.spend.usd.toFixed(2)}.${trouble.size ? ` A backup read some pages: ${[...trouble].join(' ')}` : ''}` };
  await save(store, cfg, { origin: 'auto', message: `Research: ${summary}`.slice(0, 200), inbox: old => ({ ...old, runs: [...old.runs.filter(r => r.check !== job), run] }) });
  return { searches, found, pages, waiting, usd: d.spend.usd, errors: [...new Set(errors)], summary };
}

/** A person's answer to a held change. Saving it goes through the same gate as everything else. */
export async function decide(store: Store, cfg: IndustryConfig, id: string, yes: boolean): Promise<void> {
  const h = (await store.read(cfg)).inbox.held.find(x => x.id === id);
  if (!h) throw new ChangesetError(['Someone has already decided this one.']);
  await save(store, cfg, { change: yes ? h.change : undefined, origin: 'auto', message: yes ? undefined : `Dismissed: ${h.change.title}`.slice(0, 200), inbox: old => {
    if (!old.held.some(x => x.id === id)) throw new ChangesetError(['Someone has already decided this one.']);
    const held = old.held.filter(x => x.id !== id), more = held.some(x => x.page === h.page);
    return { ...old, held, pages: old.pages.map(p => (p.id !== h.page ? p : { ...p, state: yes ? 'saved' : p.state === 'held' && !more ? 'nothing' : p.state })) };
  } });
}
