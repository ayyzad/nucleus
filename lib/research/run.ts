/**
 * Automatic research, one run: find pages, choose the ones worth reading, take facts from each, check every fact, and
 * save what passes. The code decides each step; Claude is only asked the three questions in claude.ts. Every page is
 * finished and saved by itself, so a run that is cut short loses nothing and the next one carries on.
 */
import Anthropic from '@anthropic-ai/sdk';
import { join, type Industry, type IndustryConfig } from '@/industries/types';
import { ChangesetError, urlKey } from '@/lib/updates/apply';
import { quoteInText } from '@/lib/updates/quotes';
import { dryRun, save } from '@/lib/updates/save';
import type { Snapshot, Store } from '@/lib/updates/store';
import type { CheckRun, HeldChange, Inbox, Page, PageState } from '@/lib/updates/types';
import { Declined, draft, liveClaude, pick, Spend, verify, type AskClaude } from './claude';
import { reference } from './context';
import { factsOf, only } from './facts';
import { liveOpen, type Open } from './page';
import { faults, sort } from './rules';
import { asked, day, liveSearch, queries, researchKeys, type Found, type Search } from './search';
import { skipped } from './sites';

export const RESEARCH = 'research';
/** Results looked at in one run. What is over goes to the next. */
const MOST = 250, AT_ONCE = 4, TRIES = 3, STUCK = 15 * 60_000;
/** Days a page is remembered. Searches look back two weeks at most, so ones passed over can go sooner. */
const KEEP: Record<PageState, number> = { waiting: 14, reading: 14, skipped: 30, unreadable: 60, failed: 60, nothing: 180, saved: 180, held: 180 };
const RANK = { high: 1, medium: 2, low: 3 };

export interface Deps { search: Search | null; open: Open; ask: AskClaude; spend: Spend; signal?: AbortSignal; say?: (line: string) => void }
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
  /** After this moment no new page is started. */
  until?: number;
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
export function liveDeps(signal?: AbortSignal): Deps { const spend = new Spend(); return { search: liveSearch(), open: liveOpen(), ask: liveClaude(new Anthropic(), spend, signal), spend, signal }; }

/** The host ends a call after five minutes. No page is started in the last half of that, and Claude is cut off in time to put the page back. */
export const HOST_LIMIT = { start: 150_000, end: 270_000 };
export const hostRun = (store: Store, cfg: IndustryConfig, begun = Date.now()) => research(store, cfg, liveDeps(AbortSignal.timeout(Math.max(1, begun + HOST_LIMIT.end - Date.now()))), { ...researchSettings(), until: begun + HOST_LIMIT.start });

const n = (x: number, one: string, many = `${one}s`) => `${x} ${x === 1 ? one : many}`;
async function lanes<T>(items: T[], width: number, fn: (x: T) => Promise<void>) { let i = 0; await Promise.all(Array.from({ length: Math.min(width, items.length) }, async () => { while (i < items.length) await fn(items[i++]); })); }
/** Nothing else in this run can work either: the key, the credit or the service itself. */
const hopeless = (e: unknown) => e instanceof Anthropic.APIError && (e.status === undefined || [401, 403, 429, 529].includes(e.status) || (e.status === 400 && /credit balance/i.test(e.message)) || e.status >= 500);
const words = (e: unknown) => (e instanceof Anthropic.AuthenticationError || /authentication method/i.test(String((e as Error)?.message)) ? 'Claude rejected the API key. Check ANTHROPIC_API_KEY.' : e instanceof Anthropic.APIError ? `Claude could not take the request (${e.status ?? 'no connection'}). ${e.message.slice(0, 200)}` : (e as Error)?.message ?? String(e));

const put = (inbox: Inbox, p: Page): Inbox => ({ ...inbox, pages: inbox.pages.map(x => (x.id === p.id ? p : x)) });
const tidy = (inbox: Inbox, today: string): Inbox => { const open = new Set(inbox.held.map(h => h.page)); return { ...inbox, pages: inbox.pages.filter(p => open.has(p.id) || p.at.slice(0, 10) >= day(today, -KEEP[p.state])) }; };

/** New filings and notices the daily checks came across. Official pages, and finding them cost nothing. */
const leads = (inbox: Inbox, today: string): Found[] => inbox.signals.filter(s => s.url && ['filings', 'offerings', 'notices'].includes(s.check) && s.date >= day(today, -14)).map(s => ({ url: s.url!, title: s.title, date: s.date, excerpt: s.detail ?? '' }));

async function find(store: Store, cfg: IndustryConfig, ind: Industry, d: Deps, o: Options, now: string): Promise<{ searches: number; found: number; errors: string[] }> {
  const today = now.slice(0, 10), errors: string[] = [], known = new Set([...Object.values(ind.kb.sources).flatMap(s => (s.url ? [urlKey(s.url)] : [])), ...ind.inbox.pages.flatMap(p => [p.id, ...p.also.map(urlKey)])]);
  const page = (f: Found, state: PageState, rank: number, note: string | null, also: string[] = []): Page => ({ id: urlKey(f.url), url: f.url, title: f.title.slice(0, 300) || f.url, found: now, at: now, state, note, rank, tries: 0, also });
  if (o.urls) {
    const add = o.urls.map(url => page({ url, title: url, date: null, excerpt: '' }, 'waiting', 0, null)), ids = new Set(add.map(p => p.id));
    await save(store, cfg, { origin: 'auto', message: 'Research: pages to read', inbox: old => ({ ...old, pages: [...add, ...old.pages.filter(p => !ids.has(p.id))] }) }, now);
    return { searches: 0, found: add.length, errors };
  }
  const qs = queries(ind, today, o), got: (Found[] | null)[] = qs.map(() => null);
  if (d.search) await lanes(qs.map((_, i) => i), 6, async i => { if (!d.signal?.aborted) try { got[i] = await d.search!(qs[i]); } catch (e) { errors.push((e as Error).message); } });
  const fresh: Found[] = [], done: string[] = [], take = (f: Found) => { const k = urlKey(f.url); if (f.url && f.title && !known.has(k) && !skipped(f.url, ind.picks.research?.skip)) { known.add(k); fresh.push(f); } };
  if (!o.about) leads(ind.inbox, today).forEach(take);
  // a search whose results did not fit is asked again next time
  qs.forEach((q, i) => { if (got[i] && fresh.length < MOST) { got[i]!.forEach(take); done.push(q.key); } });
  const batch = fresh.slice(0, MOST + 10);
  d.say?.(`${n(done.length, 'search', 'searches')}, ${n(batch.length, 'new page')}`);
  const stories = batch.length ? await pick(d.ask, ind, batch, today, day(today, -30)) : [], chosen = new Set(stories.flatMap(s => [s.best, ...s.others]));
  const add = [...stories.map(s => page(batch[s.best], 'waiting', RANK[s.value], s.what, s.others.map(i => batch[i].url))), ...batch.flatMap((f, i) => (chosen.has(i) ? [] : [page(f, 'skipped', 9, 'Passed over from its title and excerpt.')]))];
  d.say?.(`${n(stories.length, 'story', 'stories')} worth reading`);
  await save(store, cfg, { origin: 'auto', message: `Research: ${n(add.length, 'page')} found`, inbox: old => { const have = new Set(old.pages.map(p => p.id)); return tidy(asked({ ...old, pages: [...add.filter(p => !have.has(p.id)), ...old.pages] }, done, today), today); } }, now);
  return { searches: done.length, found: batch.length, errors: [...new Set(errors)] };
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

async function readOne(store: Store, cfg: IndustryConfig, d: Deps, o: Options, page: Page, ref: string, now: string): Promise<PageReport> {
  const today = now.slice(0, 10), report = (state: PageState, note: string, x: Partial<PageReport> = {}): PageReport => ({ page: { ...page, state, note: note.slice(0, 1200), at: now }, saved: [], hold: [], out: [], ...x });
  const none = async (state: PageState, note: string) => { const r = report(state, note); await save(store, cfg, { origin: 'auto', message: `Research: ${page.title}`.slice(0, 200), inbox: old => put(old, r.page) }); return r; };
  let url = page.url, read = await d.open(url, d.signal);
  for (const other of page.also) { if (read) break; url = other; read = await d.open(url, d.signal); }
  if (!read) return none('unreadable', 'The page could not be opened, or had no text to read.');
  const at = { url, title: page.title }, quoted = <T extends { sources: { quote: string; check?: string }[] }>(cs: T): T => ({ ...cs, sources: cs.sources.map(s => ({ ...s, check: quoteInText(read!.text, s.quote) ? 'found' : 'missing' })) });
  let snap: Snapshot = await store.read(cfg);
  const { change, note } = await draft(d.ask, join(cfg, snap), at, read, today, ref, (raw, last) => {
    const cs = quoted(raw), bad = last ? [] : faults(snap.kb, cs, read!.text, today), facts = factsOf(snap.kb, cs);
    // on the last try the facts whose words are missing are left out, and the rest still has to fit
    try { dryRun(cfg, snap, last ? only(cs, facts.filter(f => f.sources.every(s => s.check === 'found'))) : { ...cs, sources: cs.sources.map(s => ({ ...s, check: undefined })) }, 'auto', now); } catch (e) { if (!(e instanceof ChangesetError)) throw e; bad.push(...e.problems); }
    return [...new Set(bad)];
  });
  if (!change) return none('nothing', note);
  const cs = quoted(change), facts = factsOf(snap.kb, cs);
  if (!facts.length) return none('nothing', note);
  const verdicts = await verify(d.ask, join(cfg, snap), at, read, today, facts.map(f => ({ text: f.text, quotes: f.sources.map(s => s.quote) })));

  // other pages may have been saved meanwhile, so the rules run on the data as it is now
  snap = await store.read(cfg);
  let r = sort(snap.kb, cs, verdicts, { url, review: o.review });
  const held = (list: typeof r.hold): HeldChange[] => list.map((h, i) => ({ id: `${page.id}#${now.replace(/\D/g, '').slice(0, 14)}${i ? `-${i + 1}` : ''}`, at: now, page: page.id, change: h.change, why: h.why }));
  const left = () => (r.out.length ? ` Left out: ${r.out.map(x => `${x.text.slice(0, 140)} (${x.why})`).join('; ')}` : '');
  const finish = async (): Promise<PageReport> => {
    const state = r.save ? 'saved' : r.hold.length ? 'held' : 'nothing', out = report(state, `${state === 'nothing' ? 'Nothing new was left after the checks.' : change.note}${left()}`, { saved: r.saved, hold: r.hold, out: r.out });
    await save(store, cfg, { change: r.save ?? undefined, origin: 'auto', message: r.save ? undefined : `Research: ${page.title}`.slice(0, 200), inbox: old => { const x = put(old, out.page); return { ...x, held: [...held(r.hold), ...x.held] }; } });
    return out;
  };
  try { return await finish(); }
  catch (e) {
    if (!(e instanceof ChangesetError)) throw e;
    r = { ...r, save: null, saved: [], hold: [{ change: cs, facts: facts.map(f => f.text), why: [`It did not fit the data as it is now: ${e.problems[0]}`] }] };
    return finish();
  }
}

export async function research(store: Store, cfg: IndustryConfig, d: Deps, o: Options): Promise<Report> {
  const start = new Date().toISOString(), errors: string[] = [], pages: PageReport[] = [], clock = () => new Date().toISOString();
  let searches = 0, found = 0, stop: string | null = null, busy = 0;
  try { const f = await find(store, cfg, join(cfg, await store.read(cfg)), d, o, start); searches = f.searches; found = f.found; errors.push(...f.errors); }
  catch (e) { stop = words(e); errors.push(stop); }

  // the same words at the start of every request, so Claude reads them once and reuses them for the whole run
  const ref = reference((await store.read(cfg)).kb), among = o.urls ? new Set(o.urls.map(urlKey)) : null, most = o.pages ?? 100, tried = new Set<string>();
  let started = 0;
  /** What a page has cost so far this run, or a guess before the first is done. */
  const each = () => (pages.length ? Math.max(0.05, d.spend.usd / pages.length) : 0.2);
  const room = () => !stop && started < most && !d.signal?.aborted && (!o.until || Date.now() < o.until) && (d.spend.usd + (busy + 1) * each()) * 100 <= o.cents;
  await Promise.all(Array.from({ length: AT_ONCE }, async () => {
    while (room()) {
      started++; busy++;
      let page: Page | null = null;
      try {
        page = await claim(store, cfg, clock(), among, tried);
        if (!page) return;
        d.say?.(`reading ${page.url}`);
        pages.push(await readOne(store, cfg, d, o, page, ref, clock()));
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
  const summary = `${o.urls ? '' : `${n(searches, 'search', 'searches')}, ${n(found, 'new page')}. `}${n(done, 'page')} read: ${n(saved, 'fact')} added${hold ? `, ${n(hold, 'item')} waiting for you` : ''}.${waiting ? ` ${n(waiting, 'page')} left for the next run.` : ''}`;
  const run: CheckRun = { check: RESEARCH, at: start, ok: !errors.length, found: saved, error: errors.length ? [...new Set(errors)].join(' ').slice(0, 600) : null, note: `${summary} Claude cost $${d.spend.usd.toFixed(2)}.` };
  await save(store, cfg, { origin: 'auto', message: `Research: ${summary}`.slice(0, 200), inbox: old => ({ ...old, runs: [...old.runs.filter(r => r.check !== RESEARCH), run] }) });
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
