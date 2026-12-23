/**
 * Scheduled checks. Most compare the data with an official register using fixed rules. `steps` and `gaps` ask a model
 * whether companies sit at the right step and what is missing about them, and like the rest they only report.
 * What they notice goes to the inbox on the Updates page. The one thing they write into the data themselves is the
 * exchange of a ticker already on file, because the SEC publishes that as a plain table.
 */
import type { Industry } from '@/industries/types';
import type { Entity, KnowledgeBase } from '@/lib/types';
import { urlKey } from './apply';
import { findGaps, resting } from './gaps';
import { openPublic } from './quotes';
import { auditSteps, placings, type Judges } from './steps';
import { emptyChangeset, type Changeset, type CheckRun, type Inbox, type Signal } from './types';

export type Get = (url: string, init?: RequestInit) => Promise<unknown>;
interface Ctx { ind: Industry; kb: KnowledgeBase; get: Get; /** Date only. */ since: string; today: string; status: (url: string) => Promise<number>; /** Go through everything, however long it takes. */ all: boolean; /** Null when there is no key for Claude. */ judges: Judges | null }
export interface Check {
  id: string;
  name: string;
  /** Shown on the Updates page. */
  what: string;
  /** `feed`: new items since last time. `state`: the full list of what is true now, replaced on every run. */
  kind: 'feed' | 'state';
  /** Days between runs. */
  every: number;
  /** `looked`: for a `state` check that covers a part at a time, the ids it can speak for. The rest keep what was said before. */
  run: (c: Ctx) => Promise<{ signals: Omit<Signal, 'check'>[]; change?: Changeset; looked?: Set<string>; note?: string }>;
}

const SEC_TABLE = 'https://www.sec.gov/files/company_tickers_exchange.json';
const EXCHANGE: Record<string, string> = { nasdaq: 'NASDAQ', nyse: 'NYSE', cboe: 'CBOE', otc: 'OTC' };
const US = new Set(['NYSE', 'NASDAQ', 'NYSEAMERICAN', 'CBOE', 'OTC']);
interface Registrant { cik: string; name: string; ticker: string; exchange: string | null }

const plain = (s: string) => s.toLowerCase().replace(/\([^)]*\)/g, ' ').replace(/[^a-z0-9]+/g, ' ').replace(/\b(the|inc|corp|corporation|company|co|ltd|limited|llc|plc|sa|ag|nv|holdings?|group|de|ord|new)\b/g, ' ').replace(/\s+/g, ' ').trim();
/** The same company under two spellings. Tickers repeat across exchanges, so a ticker alone is never enough. */
/** The same name, give or take "Inc." and capitals. */
export const equalName = (a: string, b: string) => { const x = plain(a); return !!x && x === plain(b); };
export const sameName = (a: string, b: string) => { const x = plain(a), y = plain(b); return !!x && !!y && (x === y || x.startsWith(`${y} `) || y.startsWith(`${x} `)); };

/** Two registers read the same SEC table; fetch it once per run. */
const tables = new WeakMap<Get, Promise<Registrant[]>>();
function registrants(get: Get): Promise<Registrant[]> {
  let t = tables.get(get);
  if (!t) {
    t = get(SEC_TABLE).then(x => {
      const { fields, data } = x as { fields: string[]; data: (string | number | null)[][] };
      const at = (k: string) => { const i = fields.indexOf(k); if (i < 0) throw new Error(`the SEC table no longer has a "${k}" column`); return i; };
      const [c, n, k, e] = [at('cik'), at('name'), at('ticker'), at('exchange')];
      return data.map(r => ({ cik: String(r[c]), name: String(r[n]), ticker: String(r[k]), exchange: r[e] ? EXCHANGE[String(r[e]).toLowerCase()] ?? String(r[e]).toUpperCase() : null }));
    });
    tables.set(get, t);
  }
  return t;
}
/** The SEC number settles it when one is on file, for companies known by another name than the one they file under. */
const onFile = (e: Entity, rows: Registrant[], ind: Industry) => { const cik = ind.picks.checks?.registrants?.[e.id]; return rows.find(r => r.ticker === e.listing?.ticker && (cik ? Number(cik) === Number(r.cik) : sameName(r.name, e.name))); };

const listings: Check = {
  id: 'listings', name: 'Tickers and exchanges', kind: 'state', every: 1,
  what: 'Compares every US ticker on file with the SEC’s own table, and looks for companies here that have just listed. A missing or moved exchange is corrected in the data.',
  async run({ ind, kb, get, today }) {
    const rows = await registrants(get), signals: Omit<Signal, 'check'>[] = [];
    const cs = emptyChangeset('Exchange filled in from the SEC table', 'Applied by the daily check.');
    const byCik = new Map(rows.map(r => [Number(r.cik), r]));
    for (const e of kb.entities.filter(x => x.entity_type === 'company')) {
      if (e.listing) {
        if (e.listing.exchange && !US.has(e.listing.exchange)) continue;
        const r = onFile(e, rows, ind);
        if (!r) { signals.push({ id: `listings:gone:${e.id}:${e.listing.ticker}`, entity: e.id, date: today, title: `${e.name}: the SEC table has no ${e.listing.ticker} under this name`, detail: 'It may have been renamed, bought or delisted.', url: 'https://www.sec.gov/edgar/search/' }); continue; }
        // the SEC files NYSE American under NYSE, so that alone is not a move
        if (!r.exchange || r.exchange === e.listing.exchange || (e.listing.exchange === 'NYSEAMERICAN' && r.exchange === 'NYSE')) continue;
        const ref = `sec${cs.sources.length + 1}`;
        cs.sources.push({ ref, url: SEC_TABLE, title: 'SEC table of company tickers and exchanges', publisher: 'SEC', published_date: today, source_type: 'sec_filing', quote: `${r.name}, ${r.ticker}, ${r.exchange}`, check: 'found' });
        cs.fields.push({ entity: e.id, field: 'listing.exchange', from: e.listing.exchange, to: r.exchange, sources: [ref] });
      } else {
        const cik = ind.picks.checks?.registrants?.[e.id];
        const r = (cik && byCik.get(Number(cik))) || (['private', 'unknown'].includes(e.status.ownership_status) ? rows.find(x => plain(x.name) === plain(e.name)) : undefined);
        if (r) signals.push({ id: `listings:new:${e.id}:${r.ticker}`, entity: e.id, date: today, title: `${e.name} may now be listed as ${r.ticker}${r.exchange ? ` on ${r.exchange}` : ''}`, detail: `The SEC table lists ${r.name}. Confirm it is the same company before adding the ticker.`, url: `https://www.sec.gov/cgi-bin/browse-edgar?action=getcompany&CIK=${r.cik.padStart(10, '0')}` });
      }
    }
    return { signals, change: cs.fields.length ? cs : undefined };
  },
};

const FORMS: Record<string, string> = {
  '8-K': 'Current report', '10-Q': 'Quarterly report', '10-K': 'Annual report', '6-K': 'Foreign issuer report', '20-F': 'Annual report', '40-F': 'Annual report', 'S-1': 'Registration to sell shares', 'F-1': 'Registration to sell shares', '424B4': 'Final prospectus',
  '424B5': 'Prospectus supplement', D: 'Private offering notice', 'SC 13D': 'Stake above 5%', 'SCHEDULE 13D': 'Stake above 5%', 'SC 13G': 'Passive stake above 5%', 'SCHEDULE 13G': 'Passive stake above 5%', 'DEF 14A': 'Proxy statement', '25-NSE': 'Removal from listing', 'S-4': 'Merger registration',
};
const ITEMS: Record<string, string> = {
  '1.01': 'entered a material agreement', '1.02': 'ended a material agreement', '1.03': 'bankruptcy', '2.01': 'completed an acquisition or sale', '2.02': 'results', '2.03': 'took on debt', '2.05': 'restructuring costs', '3.01': 'listing notice', '3.02': 'sold unregistered shares',
  '4.01': 'changed auditor', '5.01': 'change of control', '5.02': 'directors or officers changed', '7.01': 'investor disclosure', '8.01': 'other events',
};
interface Submissions { name: string; filings: { recent: Record<'accessionNumber' | 'filingDate' | 'form' | 'primaryDocument' | 'items', string[]> } }
const filings: Check = {
  id: 'filings', name: 'SEC filings', kind: 'feed', every: 1,
  what: 'Lists new filings from the companies here that file with the SEC, including Form D notices, which is how private rounds first become public.',
  async run({ ind, kb, get, since }) {
    const rows = await registrants(get), ciks = new Map<string, string>(), quiet = new Set(ind.picks.checks?.quietRoles ?? []);
    for (const e of kb.entities) if (e.listing && !e.roles.every(r => quiet.has(r))) { const r = (!e.listing.exchange || US.has(e.listing.exchange)) && onFile(e, rows, ind); if (r) ciks.set(e.id, r.cik); }
    // the rest are companies with no ticker, such as private ones that file a Form D
    Object.entries(ind.picks.checks?.registrants ?? {}).forEach(([id, cik]) => { if (!kb.entities.find(e => e.id === id)?.listing) ciks.set(id, cik); });
    const signals: Omit<Signal, 'check'>[] = [];
    for (const [id, cik] of ciks) {
      const s = await get(`https://data.sec.gov/submissions/CIK${cik.padStart(10, '0')}.json`) as Submissions, f = s.filings.recent;
      const name = kb.entities.find(e => e.id === id)?.name ?? s.name;
      f.accessionNumber.forEach((acc, i) => {
        const form = f.form[i], base = form.replace(/\/A$/, '');
        if (f.filingDate[i] < since || !FORMS[base]) return;
        const items = (f.items?.[i] ?? '').split(',').map(x => ITEMS[x.trim()]).filter(Boolean);
        signals.push({ id: `filings:${acc}`, entity: id, date: f.filingDate[i], title: `${name} filed ${/^[D\d]/.test(form) ? `Form ${form}` : form}${items.length ? `: ${items.join(', ')}` : ''}`, detail: `${FORMS[base]}${form.endsWith('/A') ? ', amended' : ''}`, url: `https://www.sec.gov/Archives/edgar/data/${Number(cik)}/${acc.replace(/-/g, '')}/${f.primaryDocument[i] ?? ''}` });
      });
    }
    return { signals };
  },
};

interface FrPage { count: number; results?: { document_number: string; title: string; type: string; publication_date: string; html_url: string; agencies: { name?: string; raw_name: string }[] }[] }
interface SecSearch { hits: { hits: { _source: { ciks: string[]; display_names: string[]; file_date: string; form: string; adsh: string; xsl?: string | null } }[] } }
/** Investors often pool money in a vehicle named after the company. Its Form D is public even when the company files none. */
const offerings: Check = {
  id: 'offerings', name: 'Private share sales', kind: 'feed', every: 1,
  what: 'Searches the SEC for Form D notices from vehicles named after a private company here. They show money being raised for it, and who runs the vehicle.',
  async run({ ind, get, since, today }) {
    const own = new Set(Object.values(ind.picks.checks?.registrants ?? {}).map(Number)), by = new Map<string, Omit<Signal, 'check'>>();
    for (const p of ind.picks.checks?.offerings ?? []) {
      const q = new URLSearchParams({ q: `"${p.text}"`, forms: 'D', startdt: since, enddt: today, sort: 'desc' });
      const page = await get(`https://efts.sec.gov/LATEST/search-index?${q}`) as SecSearch;
      for (const { _source: d } of page.hits.hits) {
        // the search reads the whole notice, so an address or a phrase can match; only the filer's own name counts
        const issuer = d.display_names[0].replace(/\s*\(CIK \d+\)\s*$/, ''), cik = Number(d.ciks[0]);
        if (own.has(cik) || !issuer.toLowerCase().includes(p.text.toLowerCase()) || by.has(d.adsh)) continue;
        by.set(d.adsh, { id: `offerings:${d.adsh}`, entity: p.entity, date: d.file_date, title: `${issuer} filed Form ${d.form}`, detail: 'Private offering notice from a vehicle with this name, not from the company itself. It lists who runs the vehicle and how much was sold.', url: `https://www.sec.gov/Archives/edgar/data/${cik}/${d.adsh.replace(/-/g, '')}/${d.xsl ?? 'xslFormDX01'}/primary_doc.xml` });
      }
    }
    return { signals: [...by.values()] };
  },
};

const notices: Check = {
  id: 'notices', name: 'Regulator notices', kind: 'feed', every: 1,
  what: 'Searches the Federal Register for new documents that name the projects, companies and fuels here: license applications, hearings, rules and awards.',
  async run({ ind, get, since }) {
    const cfg = ind.picks.checks?.notices, by = new Map<string, Omit<Signal, 'check'>>();
    for (const p of cfg?.phrases ?? []) {
      const q = new URLSearchParams([['conditions[term]', `"${p.text}"`], ['conditions[publication_date][gte]', since], ['per_page', '100'], ['order', 'newest'], ...cfg!.agencies.map(a => ['conditions[agencies][]', a]), ...['document_number', 'title', 'type', 'publication_date', 'html_url', 'agencies'].map(f => ['fields[]', f])]);
      const page = await get(`https://www.federalregister.gov/api/v1/documents.json?${q}`) as FrPage;
      for (const d of page.results ?? []) {
        const old = by.get(d.document_number);
        if (old) { old.entity ??= p.entity ?? null; if (!old.detail!.includes(`“${p.text}”`)) old.detail += `, “${p.text}”`; continue; }
        by.set(d.document_number, { id: `notices:${d.document_number}`, entity: p.entity ?? null, date: d.publication_date, title: d.title, detail: `${d.type}, ${d.agencies.at(-1)?.name ?? d.agencies.at(-1)?.raw_name ?? 'federal agency'}. Names “${p.text}”`, url: d.html_url });
      }
    }
    return { signals: [...by.values()] };
  },
};

interface AwardPage { results: { 'Award ID': string; 'Recipient Name': string; 'Award Amount': number; 'Start Date': string | null; 'Awarding Agency': string; Description: string | null; generated_internal_id: string }[]; page_metadata?: { hasNext: boolean } }
/** USAspending refuses a request that mixes these groups. */
const AWARD_TYPES = [['A', 'B', 'C', 'D'], ['IDV_A', 'IDV_B', 'IDV_B_A', 'IDV_B_B', 'IDV_B_C', 'IDV_C', 'IDV_D', 'IDV_E'], ['02', '03', '04', '05', 'F001', 'F002'], ['06', '10', 'F006', 'F007']];
const awards: Check = {
  id: 'awards', name: 'Federal awards', kind: 'feed', every: 7,
  what: 'Asks USAspending for new federal contracts and grants to the companies here, with the amount obligated.',
  async run({ ind, get, since, today }) {
    const signals = new Map<string, Omit<Signal, 'check'>>();
    const asked = ind.picks.checks?.awards ?? [];
    // four names at a time: one by one is slow, and all at once makes the register time out
    for (let i = 0; i < asked.length; i += 4) for (const codes of AWARD_TYPES) for (let n = 1; n <= 5; n++) {
      const body = { filters: { recipient_search_text: asked.slice(i, i + 4).map(a => a.recipient), award_type_codes: codes, time_period: [{ start_date: since, end_date: today, date_type: 'new_awards_only' }] }, fields: ['Award ID', 'Recipient Name', 'Award Amount', 'Start Date', 'Awarding Agency', 'Description', 'generated_internal_id'], limit: 100, page: n, sort: 'Award Amount', order: 'desc' };
      const page = await get('https://api.usaspending.gov/api/v2/search/spending_by_award/', { method: 'POST', body: JSON.stringify(body), headers: { 'content-type': 'application/json' } }) as AwardPage;
      for (const r of page.results) {
        // the search is loose, so keep only the companies that were asked for
        const a = asked.find(x => sameName(r['Recipient Name'], x.recipient));
        if (!a) continue;
        const usd = r['Award Amount'];
        signals.set(r.generated_internal_id, { id: `awards:${r.generated_internal_id}`, entity: a.entity, date: r['Start Date'] ?? today, title: `${r['Awarding Agency']} award ${r['Award ID']}${usd ? `, $${Math.round(usd).toLocaleString('en-US')} obligated` : ''}`, detail: r.Description?.slice(0, 240) ?? null, url: `https://www.usaspending.gov/award/${encodeURIComponent(r.generated_internal_id)}` });
      }
      if (!page.page_metadata?.hasNext) break;
    }
    return { signals: [...signals.values()] };
  },
};

const dates: Check = {
  id: 'dates', name: 'Dates that have passed', kind: 'state', every: 1,
  what: 'Finds targets in the data whose date has gone by with no outcome recorded.',
  async run({ kb, today }) {
    return { signals: kb.entities.flatMap(e => e.dates.filter(d => d.is_target && d.end_date < today && !e.dates.some(x => !x.is_target && x.event_key === d.event_key)).map(d => ({ id: `dates:${d.id}`, entity: e.id, date: d.end_date, title: `${e.name}: ${d.label}`, detail: 'The target date has passed. Did it happen?', url: null }))) };
  },
};

/** Which day of the seven a page is opened on. Stays the same as the list grows. */
const weekday = (id: string) => [...id].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 0) % 7;
const links: Check = {
  id: 'links', name: 'Source pages still there', kind: 'state', every: 1,
  what: 'Opens every cited page once a week, a seventh of them each day, and reports the ones the site says are gone. Pages that only refuse automated visitors are not reported.',
  async run({ kb, status, today, all }) {
    const turn = Math.floor(Date.parse(today) / 86_400_000) % 7, signals: Omit<Signal, 'check'>[] = [];
    const list = Object.values(kb.sources).filter(s => s.url && (all || weekday(s.id) === turn));
    let i = 0;
    await Promise.all(Array.from({ length: 8 }, async () => {
      while (i < list.length) {
        const s = list[i++], code = await status(s.url!);
        if (code !== 404 && code !== 410) continue;
        const uses = kb.relationships.filter(r => r.sources.includes(s.id)).length + kb.entities.filter(e => e.sources.includes(s.id)).length;
        signals.push({ id: `links:${s.id}`, entity: null, date: today, title: `${s.title ?? s.url} is gone (${code})`, detail: `${s.id} backs ${uses} ${uses === 1 ? 'entry' : 'entries'}. Find another source for them.`, url: s.url });
      }
    }));
    return { signals: signals.sort((a, b) => a.id.localeCompare(b.id, 'en', { numeric: true })), looked: new Set(list.map(s => `links:${s.id}`)) };
  },
};

/** Whose turn it is: whoever changed since the last run, and a seventh of the rest. */
function due(ind: Industry, since: string, today: string, all: boolean) {
  const turn = Math.floor(Date.parse(today) / 86_400_000) % 7, fresh = new Set(ind.log.changes.filter(c => c.at.slice(0, 10) >= since).flatMap(c => [...c.touched.entities, ...c.touched.links]));
  ind.kb.relationships.forEach(r => { if (fresh.has(r.id)) { fresh.add(r.from_id); fresh.add(r.to_id); } });
  return (id: string, key = id) => all || fresh.has(id) || weekday(key) === turn;
}
/** What a check cost, given what had been spent before it began: the checks of one pass share a purse. */
const cost = (j: Judges, before: number) => (j.spend ? ` Cost $${(j.spend.usd - before).toFixed(4)}.` : '');

const steps: Check = {
  id: 'steps', name: 'Companies at the right step', kind: 'state', every: 1,
  what: 'A small AI model reads what is on file about each company and says which steps it belongs at. Where that differs from where it is filed, a stronger model decides. New and changed entries are read the next day, the rest once a week.',
  async run({ ind, today, since, all, judges }) {
    const before = judges?.spend?.usd ?? 0;
    const mine = due(ind, since, today, all);
    const r = await auditSteps(ind, placings(ind).filter(p => mine(p.entity.id, p.key)), today, judges);
    return { signals: r.signals, looked: r.looked, note: `Read ${r.looked.size}, doubted ${r.doubted.length}, reported ${r.signals.length}.${judges ? cost(judges, before) : ' No key for Claude, so only the word rule ran.'}` };
  },
};

const gaps: Check = {
  id: 'gaps', name: 'What is still missing', kind: 'state', every: 1,
  what: 'After the research, a small AI model reads what is on file about each company and names the most important thing that is not. The most important eight are then looked up on the web within minutes, once each. New and changed companies are read the next day, the rest once a week.',
  async run({ ind, today, since, all, judges }) {
    if (!judges) return { signals: [], looked: new Set(), note: 'No key for Claude, so it did not run.' };
    const before = judges.spend?.usd ?? 0;
    const r = await findGaps(ind, due(ind, since, today, all), today, judges);
    return { signals: r.signals, looked: r.looked, note: `Read ${r.read} companies, found ${r.signals.length} ${r.signals.length === 1 ? 'gap' : 'gaps'}.${cost(judges, before)}` };
  },
};

export const CHECKS: Check[] = [filings, offerings, notices, awards, listings, dates, links, steps, gaps];

const day = (iso: string, shift = 0) => new Date(Date.parse(iso) + shift * 86_400_000).toISOString().slice(0, 10);
const KEEP_DAYS = 180, FIRST_DAYS = 45, OVERLAP = 3;

/** What one check came back with, kept apart from the inbox so it can be added to whatever the inbox holds by then. */
export interface Outcome { kind: Check['kind']; run: CheckRun; signals: Signal[]; looked?: Set<string>; change?: Changeset }

/** Runs what is due, or what is named. One failing register never stops the others. Writes nothing. */
export async function runChecks(ind: Industry, o: { now: string; only?: string[]; force?: boolean; all?: boolean; get?: Get; status?: (url: string) => Promise<number>; judges?: Judges | null }): Promise<Outcome[]> {
  const { kb, inbox } = ind, get = o.get ?? liveGet(), status = o.status ?? liveStatus, today = o.now.slice(0, 10), out: Outcome[] = [];
  for (const c of CHECKS) {
    if (o.only?.length && !o.only.includes(c.id)) continue;
    const last = inbox.cursors[c.id];
    if (!o.force && last && day(last, c.every) > today) continue;
    // look back a few days past the last good run, because registers post late; ids keep repeats out
    const since = last ? day(last, -OVERLAP) : day(today, -FIRST_DAYS);
    try {
      const r = await c.run({ ind, kb, get, status, since, today, all: !!o.all, judges: o.judges ?? null }), have = new Set(inbox.signals.map(s => s.id));
      const signals = r.signals.map(s => ({ ...s, check: c.id }));
      out.push({ kind: c.kind, run: { check: c.id, at: o.now, ok: true, found: signals.filter(s => !have.has(s.id)).length, error: null, ...(r.note ? { note: r.note } : {}) }, signals, looked: r.looked, change: r.change });
    } catch (e) { out.push({ kind: c.kind, run: { check: c.id, at: o.now, ok: false, found: 0, error: (e as Error).message.slice(0, 300) }, signals: [] }); }
  }
  return out;
}

/** Adds results to the inbox. Pure, so a save that has to start over can do it again on the newer inbox. */
export function fold(inbox: Inbox, kb: KnowledgeBase, outcomes: Outcome[], today: string): Inbox {
  let signals = inbox.signals;
  const runs = new Map(inbox.runs.map(r => [r.check, r])), cursors = { ...inbox.cursors };
  for (const { run, kind, signals: fresh, looked } of outcomes) {
    const id = run.check, have = new Map(signals.map(s => [s.id, s.date]));
    runs.set(id, run);
    if (!run.ok) continue;
    cursors[id] = today;
    signals = kind === 'state'
      ? [...signals.filter(s => s.check !== id || (looked && !looked.has(s.id))), ...fresh.map(s => (id === 'dates' ? s : { ...s, date: have.get(s.id) ?? s.date }))]
      : [...signals, ...fresh.filter(s => !have.has(s.id))];
  }
  return tidy({ ...inbox, runs: [...runs.values()], cursors, signals }, kb, today);
}

/** A notice leaves the inbox once its page is cited in the data, or after six months. A dead page leaves with its source, a misplaced company when it is moved, a gap when it was searched for. */
export function tidy(inbox: Inbox, kb: KnowledgeBase, today: string): Inbox {
  const at = new Set(placings({ kb }).map(p => p.key)), cited = new Set(Object.values(kb.sources).filter(s => s.url).map(s => urlKey(s.url!))), feeds = new Set(CHECKS.filter(c => c.kind === 'feed').map(c => c.id));
  return { ...inbox, signals: inbox.signals.filter(s => (s.check === 'links' ? s.id.slice(6) in kb.sources : s.check === 'steps' ? at.has(s.id) : s.check === 'gaps' ? kb.entities.some(e => e.id === s.entity) && !resting(inbox, s.id, today) : !feeds.has(s.check)) || (feeds.has(s.check) && s.date >= day(today, -KEEP_DAYS) && !(s.url && cited.has(urlKey(s.url))))).sort((a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id)) };
}

const wait = (ms: number) => new Promise(r => setTimeout(r, ms));
/** Polite client for the public registers: a named agent for the SEC, a pause between calls, three tries. */
export function liveGet(contact = process.env.SEC_CONTACT): Get {
  return async (url, init) => {
    const host = new URL(url).hostname, sec = host.endsWith('sec.gov');
    if (sec && !contact) throw new Error('SEC_CONTACT is not set. The SEC asks automated visitors to name a contact email.');
    for (let i = 0; ; i++) {
      await wait(sec ? 150 : 60);
      let why: string;
      try {
        const res = await fetch(url, { ...init, signal: AbortSignal.timeout(30_000), headers: { 'user-agent': sec ? `Nucleus ${contact}` : 'Nucleus/1.0', accept: 'application/json', ...init?.headers } });
        if (res.ok) return await res.json();
        why = `${host} answered ${res.status}`;
        if (res.status < 500 && res.status !== 429) throw Object.assign(new Error(why), { final: true });
      } catch (e) { if ((e as { final?: boolean }).final) throw e; why = `${host}: ${(e as Error).message}`; }
      if (i >= 2) throw new Error(why);
      await wait(2000 * 2 ** i);
    }
  };
}
export async function liveStatus(url: string): Promise<number> {
  try { const res = await openPublic(url); await res.body?.cancel(); return res.status; } catch { return 0; }
}
