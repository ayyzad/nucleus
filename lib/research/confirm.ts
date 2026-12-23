/**
 * Big news waits until it is certain. A new chief executive, a funding round, a change of owner, a signed supply deal, a
 * license, a plant that starts or closes, and a target that moves are only saved first-hand (the company's own site, its
 * press release, a government) or when two sites that did not get it from each other say the same.
 */
import { nameKey } from '@/lib/coverage';
import { relHuman } from '@/lib/format';
import type { KnowledgeBase, Modality } from '@/lib/types';
import type { Changeset, HeldChange } from '@/lib/updates/types';
import { factsOf, type Fact } from './facts';
import { posts, topJobs } from './posts';
import { host } from './sites';

export interface Backing { waiting: HeldChange[]; /** The words of the page. */ text: string; /** Whether a type of link says who supplies whom. */ supply: (type: string) => boolean }

/* ---------- What counts as big ---------- */
const OWNER = new Set(['OWNS', 'CONTROLS', 'INVESTS_IN', 'ACQUIRED_ASSETS_OF']), LICENSE = new Set(['LICENSED', 'AUTHORIZES']);
/** Talks and plans that bind nobody, and history. */
const SOFT = new Set<Modality>(['potential', 'considering', 'mou', 'historical']);
const DECIDED = /\b(grant\w*|approv\w*|issu\w*|award\w*|refus\w*|reject\w*|den(?:y|ied|ies)|revok\w*|withdr[ae]w\w*|authori[sz]\w*|licen[cs]ed|clear(?:s|ed|ance))\b/i, ASKED = /\b(application|request\w*|docket\w*|submi\w*|filed)\b/i, RULED = /\b(grant\w*|approv\w*|issu\w*|refus\w*|reject\w*|den(?:y|ied|ies)|revok\w*)\b/i;
const RUNS = /\b(criticality|first power|commission(?:s|ed|ing)|restart\w*|reopen\w*|shut\w*|clos(?:e|es|ed|ure|ing)|cancel\w*|halt\w*|abandon\w*|suspend\w*|decommission\w*)\b|\b(production|operations?|operating|mining|enrichment|deliveries)\b.*\b(start\w*|beg[aiu]n\w*|resum\w*|stop\w*|ceas\w*|end(?:s|ed))\b|\b(start\w*|beg[aiu]n\w*|resum\w*|stop\w*|ceas\w*)\b.*\b(production|operations?|operating|mining|enrichment)\b/i;
const BOUGHT = /\b(acqui\w*|merg\w*|takeover|buyout|bought|divest\w*|purchase|stake)\b/i, TALKS = /\b(talks?|memorandum|mou|explor(?:e|es|ed|ing)|consider(?:s|ed|ing)?|letter of intent|non-?binding|negotiat\w*|propos(?:e|es|ed|al))\b/i;
/** Words for something that has happened. Next to them, a word such as "talks" changes nothing. */
const DONE = /\b(acquired|bought|merged|completed|closed|appointed|named|resigned|stepped down|granted|approved|issued|awarded|refused|rejected|revoked|raised|cancell?ed|shut|began|started|signed\b.*\b(?:contract|order|deal|supply|offtake|purchase))\b/i;
const CHANGES = /\b(appoint\w*|name[sd]?|join\w*|resign\w*|step\w* down|retire\w*|replac\w*|succeed\w*|depart\w*|dismiss\w*|fired|leaves?|left|hire[sd]?|promot\w*)\b/i;
const TOPIC = { top: 'who runs a company', round: 'a funding round', owner: 'who owns what', deal: 'a signed supply deal', license: 'a license', plant: 'a plant starting, closing or being cancelled', target: 'a target date that moves' };

type Link = Pick<Changeset['links'][number], 'type' | 'to' | 'modality' | 'properties'>;
const nameIn = (kb: KnowledgeBase, cs: Changeset, id: string) => cs.entities.find(e => e.id === id)?.name ?? kb.entities.find(e => e.id === id)?.name ?? id;
const entityIn = (kb: KnowledgeBase, cs: Changeset, id: string) => cs.entities.find(e => e.id === id) ?? kb.entities.find(e => e.id === id);
const ACTING = /\b(interim|acting)\b/i;
/** Someone filling in for the chief executive runs the company as well. */
const seats = (title: string | null | undefined, employer: string) => topJobs((title ?? '').replace(/\b(interim|acting)\b/gi, ' '), employer);

function bigLink(kb: KnowledgeBase, cs: Changeset, l: Link, supply: Backing['supply']): string | null {
  const p = l.properties ?? {};
  if (l.type === 'WORKS_AT' || l.type === 'BOARD_MEMBER_OF') return p.is_current !== false && l.modality !== 'historical' && seats(p.role_title, nameIn(kb, cs, l.to)).length ? TOPIC.top : null;
  if (SOFT.has(l.modality ?? 'confirmed')) return null;
  return l.type === 'PARTICIPATES_IN_FINANCING' && p.is_lead ? TOPIC.round : OWNER.has(l.type) ? TOPIC.owner : LICENSE.has(l.type) ? TOPIC.license : supply(l.type) ? TOPIC.deal : null;
}
/** What makes a fact too big for one second-hand page, or null. */
export function big(kb: KnowledgeBase, cs: Changeset, f: Fact, supply: Backing['supply']): string | null {
  if (f.part === 'links') return bigLink(kb, cs, cs.links[f.at], supply);
  if (f.part === 'link_edits') {
    const e = cs.link_edits[f.at], r = kb.relationships.find(x => x.id === e.link); if (!r) return null;
    const was: Link = { type: r.type, to: r.to_id, modality: r.modality, properties: { ...r.properties, is_current: null } }, now: Link = { ...was, modality: e.modality ?? r.modality, properties: { ...was.properties, ...e.properties, is_current: null } };
    return bigLink(kb, cs, was, supply) ?? bigLink(kb, cs, now, supply);
  }
  if (f.part === 'entities') {
    const e = cs.entities[f.at]; if (e.financing_details) return TOPIC.round;
    return ['facility', 'project'].includes(e.entity_type) ? bigStatus('status.regulatory_status', e.status?.regulatory_status) ?? bigStatus('status.operational_status', e.status?.operational_status) : null;
  }
  if (f.part === 'fields') { const c = cs.fields[f.at]; return c.field.startsWith('financing_details.') ? TOPIC.round : bigStatus(c.field, c.to); }
  if (f.part !== 'dates') return null;
  const d = cs.dates[f.at], e = entityIn(kb, cs, d.entity);
  if (d.is_target) return kb.entities.find(x => x.id === d.entity)?.dates.some(x => x.is_target && x.event_key === d.event_key && x.start_date !== d.start_date) ? TOPIC.target : null;
  // a company called "Explore" is not a plan
  const said = names(e?.name ?? '').reduce((s, n) => s.replaceAll(` ${n} `, ' '), flat(d.label));
  if (TALKS.test(said) && !DONE.test(said.replace(/\b(?:to|may|might|could|would) be \w+/g, ' ')) && !(posts(d.label.replace(/\b(interim|acting)\b/gi, ' ')).length && CHANGES.test(d.label))) return null;
  if (posts(d.label.replace(/\b(interim|acting)\b/gi, ' ')).length && CHANGES.test(d.label)) return TOPIC.top;
  if (BOUGHT.test(d.label)) return TOPIC.owner;
  if (d.event_type === 'financing') return e?.financing_details ? null : TOPIC.round;
  if (d.event_type === 'commercial_contract') return TOPIC.deal;
  if (d.event_type === 'regulatory') return DECIDED.test(d.label) && (RULED.test(d.label) || !ASKED.test(d.label)) ? TOPIC.license : null;
  return RUNS.test(d.label) ? TOPIC.plant : null;
}
const NEUTRAL = new Set(['unknown', 'not_applicable', 'under_review', 'active', 'planned', 'pre_construction', 'pre_operational', 'private', '']);
const bigStatus = (field: string, to: unknown) => (NEUTRAL.has(String(to ?? '')) ? null : field === 'status.regulatory_status' ? TOPIC.license : field === 'status.operational_status' ? TOPIC.plant : field === 'status.ownership_status' ? TOPIC.owner : null);

/* ---------- First-hand ---------- */
/** Domains only a government can have. */
const OFFICIAL = /\.(gov|mil)(\.[a-z]{2})?$|(^|\.)(gc\.ca|canada\.ca|gouv\.fr|go\.jp|go\.kr|europa\.eu)$/;
/** Newswires that end every release with a line of their own saying who paid for it. The others leave that to the text, which anyone can write. */
const WIRES = new Set(['prnewswire.com', 'prnewswire.co.uk', 'accessnewswire.com', 'accesswire.com']), TAIL = 3000, CUT = 60_000;
/** The name a site is registered under: "ir.centrusenergy.com" is centrusenergy.com, "news.bbc.co.uk" is bbc.co.uk. */
export const site = (url: string) => { const p = host(url).split('.'); return p.slice(p.length > 2 && p.at(-1)!.length === 2 && /^(co|com|org|net|ac|or|gov|go|gc|gouv)$/.test(p.at(-2)!) ? -3 : -2).join('.'); };
const flat = (s: string) => ` ${s.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()} `;
/** Ties that make someone the owner. Whoever only bought some of its assets does not speak for it. */
const TITLE = new Set(['OWNS', 'CONTROLS']);
const HOLDS = new Set(['OPERATES', 'OWNS', 'DEVELOPS_REACTOR_MODEL', 'BACKS_PROJECT', 'CONTROLS', 'RAISED_FINANCING']);
/** The entries a fact names. */
function named(kb: KnowledgeBase, cs: Changeset, f: Fact): string[] {
  const r = f.part === 'link_edits' ? kb.relationships.find(x => x.id === cs.link_edits[f.at].link) : null;
  return f.part === 'links' ? [cs.links[f.at].from, cs.links[f.at].to] : r ? [r.from_id, r.to_id] : f.part === 'dates' ? [cs.dates[f.at].entity] : f.part === 'fields' ? [cs.fields[f.at].entity] : f.part === 'entities' ? [cs.entities[f.at].id] : [];
}
/** The companies whose word is enough for a fact: those it names, and whoever holds the plant or raised the round it names. */
function parties(kb: KnowledgeBase, cs: Changeset, f: Fact): string[] {
  const ids = named(kb, cs, f);
  const now = (x: KnowledgeBase['relationships'][number]) => x.properties.is_current !== false && !x.properties.end_date && x.modality !== 'historical';
  const firms = (list: string[]) => [...new Set(list)].filter(id => { const t = entityIn(kb, cs, id)?.entity_type; return t && !['person', 'financing_round', 'stage', 'country'].includes(t); });
  const owns = (type: string) => OWNER.has(type) && type !== 'INVESTS_IN', owners = (of: string) => kb.relationships.filter(x => x.to_id === of && TITLE.has(x.type) && now(x)).map(x => x.from_id);
  // Who owns what is for the owners to say, never for whoever runs or backs the plant.
  const edit = f.part === 'link_edits' ? cs.link_edits[f.at] : null, link = f.part === 'links' ? cs.links[f.at] : null, type = link?.type ?? (edit && kb.relationships.find(x => x.id === edit.link)?.type);
  if (type && owns(type)) {
    const [from, to] = ids, others = owners(to).filter(x => x !== from), said = (edit ?? link)!, props = (said.properties ?? {}) as Record<string, unknown>;
    // an owner may say that it sold, if it says nothing else
    if (props.is_current === false && (!said.modality || said.modality === 'historical' || (!!link && said.modality === 'confirmed')) && Object.keys(props).every(k => ASIDE.has(k) || props[k] === null || props[k] === undefined)) return firms([from]);
    // what is on file already is changed by its owner alone, also when it is sent as a new entry, and not against another owner
    if (edit || over(said.properties) || said.modality === 'historical' || kb.relationships.some(x => x.from_id === from && x.to_id === to && owns(x.type))) return firms(others.length ? [] : [from]);
    // what is bought may say so itself, and so may whoever sells it
    return firms(others.length ? [to, ...others] : [from, to]);
  }
  // a date can say more than one thing, or be a target: what counts is that a sale is in it
  if (f.part === 'dates' ? BOUGHT.test(cs.dates[f.at].label) : f.part === 'fields' && big(kb, cs, f, () => false) === TOPIC.owner) return firms(ids.flatMap(id => [id, ...owners(id)]));
  const holders = ids.flatMap(id => [entityIn(kb, cs, id)?.financing_details?.issuer_entity_id ?? [], kb.relationships.filter(x => x.to_id === id && HOLDS.has(x.type) && now(x)).map(x => x.from_id), kb.entities.some(e => e.id === id) ? [] : cs.links.filter(x => x.to === id && HOLDS.has(x.type)).map(x => x.from)].flat());
  return firms([...ids, ...holders]);
}
/** A company's name, and the short one in brackets. */
const names = (s: string) => [s, ...[...s.matchAll(/\(([^)]{2,})\)/g)].map(x => x[1])].map(nameKey).filter(k => k.replace(/ /g, '').length > 2);
const PLAIN = '(?:energy|power|nuclear|atomics?|fuels?|uranium|resources|industries|technologies|technology|ventures|international|corp|inc|group|global|tech|usa)';
/** Its own site is its name and nothing else, give or take a word such as "energy": kairospower.com, not kairos-news.com. */
const own = (name: string, url: string) => {
  const label = site(url).split('.')[0].replace(/-/g, ''), forms = (s: string, end: RegExp) => [s, s.replace(end, '')].map(x => x.replace(/ /g, '')).filter(x => x.length > 2), sites = forms(label, new RegExp(`${PLAIN}$`));
  return names(name).some(k => forms(k, new RegExp(`( ${PLAIN})+$`)).some(n => sites.includes(n)));
};
export function firstHand(kb: KnowledgeBase, cs: Changeset, f: Fact, url: string, known: boolean, text: string): boolean {
  if (OFFICIAL.test(host(url))) return true;
  // only a company already on file speaks for itself: a page cannot bring its own witness
  const who = parties(kb, cs, f).flatMap(id => kb.entities.find(e => e.id === id)?.name ?? []);
  // anyone can pay for a release and name anyone in it, so it counts only for the issuer the wire gives at its end
  if (WIRES.has(site(url))) {
    const lines = [...text.matchAll(/^[^\p{L}\p{N}\n\r\u2028\u2029]*source\b.*$/gimu)], last = lines.at(-1), said = lines.map(l => nameKey(/^[ \t]*source:?[ \t]+(\S.{0,120})$/i.exec(l[0])?.[1] ?? ''));
    // two issuers, a line that cannot be read, or a page cut off before its end settle nothing
    const by = last && new Set(said).size === 1 && text.length < CUT && last.index > text.length - TAIL ? said[0] : ''; return !!by && who.some(n => names(n).includes(by));
  }
  return known && who.some(n => own(n, url));
}

/* ---------- Whether two pages are two sources ---------- */
const AGENCIES = ['reuters', 'bloomberg', 'associated press', 'agence france presse', 'dow jones', 'wall street journal', 'financial times', 'nikkei', 'kyodo', 'yonhap', 'interfax', 'pr newswire', 'business wire', 'globenewswire', 'globe newswire', 'access newswire', 'accesswire', 'newsfile'];
/** Where a page has its news from: its own site, and every agency it mentions. Two pages with one in common count as one source. */
export function origins(url: string, text: string): string[] { const t = flat(text), at = site(url); return [...new Set([at, ...AGENCIES.filter(a => t.includes(` ${a} `) || at.split('.')[0] === a.replace(/ /g, '')).map(a => a.replace(/ /g, ''))])]; }
const RUN = 10;
/** Ten words in a row that both have mean that one was copied from the other. */
const copied = (quotes: string[], text: string) => { const t = flat(text); return quotes.some(q => { const w = flat(q).trim().split(' '); return w.some((_, i) => i + RUN <= w.length && t.includes(` ${w.slice(i, i + RUN).join(' ')} `)); }); };
function apart(h: HeldChange, g: Fact, url: string, text: string): boolean {
  const c = h.confirm!, mine = origins(url, text), t = flat(text), label = flat(site(c.url).split('.')[0]), by = g.sources.map(s => flat(s.publisher ?? '')).filter(p => p.trim().length > 4);
  return !mine.some(o => c.origins.includes(o)) && !(label.trim().length > 4 && t.includes(label)) && !by.some(p => t.includes(p)) && !copied(g.sources.map(s => s.quote), text);
}

/* ---------- Whether they say the same ---------- */
const equal = (a: number, b: number) => Math.abs(a - b) <= 0.02 * Math.max(Math.abs(a), Math.abs(b));
const NUMBERS = ['amount_usd', 'ownership_pct', 'min_volume', 'max_volume', 'unit_count', 'term_years'] as const, WORTH = ['amount_usd', 'post_money_valuation_usd'] as const, ASIDE = new Set(['scope_note', 'status_note', 'start_date', 'end_date', 'date_precision', 'is_current']);
const over = (p: Changeset['links'][number]['properties']) => p?.is_current === false || !!p?.end_date;
/** Two figures that differ mean two stories. One that is missing on either side does not. */
const clash = (a: object, b: object, keys: readonly string[]) => keys.some(k => { const x = (a as Record<string, unknown>)[k], y = (b as Record<string, unknown>)[k]; return typeof x === 'number' && typeof y === 'number' && !equal(x, y); });

/** Words an event may open with. Any other first word may be a name. */
const OPENS = /^(?:a|an|the|its|first|new|acquired|acquires|acquisition|bought|buys|purchased|sold|sells|merged|merger|takeover|taken|signed|signs|contract|agreement|closed|closes|closing|completed|completes|completion|raised|raises|appointed|appoints|named|names|hired|hires|resigned|resigns|retired|retires|left|leaves|granted|grants|approved|approves|approval|issued|issues|awarded|awards|refused|rejected|denied|revoked|started|starts|start|began|begins|opened|opens|reopened|restarted|restarts|restart|shut|shutdown|cancelled|canceled|halted|suspended|stopped|ended|construction|production|operations?|license|licen[cs]ed|permit)$/i;
/** Whether one page's words bear out what the other says happened: every name and number in it, and most of the rest. */
function told(kb: KnowledgeBase, label: string, words: string): boolean {
  const have = flat(words).trim().split(' '), stem = (w: string) => w.slice(0, 5), stems = new Set(have.map(stem)), all = label.match(/[\p{L}\p{N}]+/gu) ?? [];
  const exact = all.filter((w, i) => /\d/.test(w) || (/^\p{Lu}/u.test(w) && !(i === 0 && OPENS.test(w)))).map(w => flat(w).trim()), rest = all.map(w => flat(w).trim()).filter(w => w.length > 3);
  // a name on file counts however it is written: newcleo has no capital
  const l = flat(label), h = flat(words), named = kb.entities.flatMap(e => names(e.name)).filter(n => l.includes(` ${n} `));
  return named.every(n => h.includes(` ${n} `)) && exact.every(w => have.includes(w)) && rest.filter(w => stems.has(stem(w))).length * 2 >= rest.length;
}

function same(kb: KnowledgeBase, a: Changeset, f: Fact, b: Changeset, g: Fact): boolean {
  if (f.part !== g.part) return false;
  // a new entry has an id of its own in every change, so entries are told apart by name, and a round by who raised it
  const key = (cs: Changeset, id: string): string => { const d = entityIn(kb, cs, id)?.financing_details; return d ? `round:${key(cs, d.issuer_entity_id)}:${d.round_stage}` : nameKey(nameIn(kb, cs, id)); };
  const both = (x: string, y: string) => key(a, x) === key(b, y);
  if (f.part === 'links') {
    const x = a.links[f.at], y = b.links[g.at], p = x.properties ?? {}, q = y.properties ?? {};
    if (x.type !== y.type || !both(x.from, y.from) || !both(x.to, y.to) || (y.modality ?? 'confirmed') !== (x.modality ?? 'confirmed') || clash(p, q, NUMBERS) || over(p) !== over(q) || !!p.is_lead !== !!q.is_lead) return false;
    if (!['WORKS_AT', 'BOARD_MEMBER_OF'].includes(x.type)) return true;
    const mine = seats(p.role_title, nameIn(kb, a, x.to)), theirs = seats(q.role_title, nameIn(kb, b, y.to));
    return mine.every(j => theirs.includes(j)) && ACTING.test(p.role_title ?? '') === ACTING.test(q.role_title ?? '');
  }
  if (f.part === 'link_edits') {
    const x = a.link_edits[f.at], y = b.link_edits[g.at], p = (x.properties ?? {}) as Record<string, unknown>, q = (y.properties ?? {}) as Record<string, unknown>;
    return x.link === y.link && x.modality === y.modality && over(x.properties) === over(y.properties) && Object.keys(p).filter(k => !ASIDE.has(k) && p[k] !== null && p[k] !== undefined).every(k => (typeof p[k] === 'number' && typeof q[k] === 'number' ? equal(p[k], q[k]) : p[k] === q[k]));
  }
  if (f.part === 'entities') {
    const x = a.entities[f.at], y = b.entities[g.at];
    if (x.financing_details && y.financing_details) return both(x.id, y.id) && !clash(x.financing_details, y.financing_details, WORTH);
    return x.entity_type === y.entity_type && both(x.id, y.id) && (['regulatory_status', 'operational_status'] as const).every(k => (x.status?.[k] ?? '') === (y.status?.[k] ?? ''));
  }
  if (f.part === 'fields') { const x = a.fields[f.at], y = b.fields[g.at]; return x.field === y.field && both(x.entity, y.entity) && (typeof x.to === 'number' && typeof y.to === 'number' ? equal(x.to, y.to) : x.to === y.to); }
  if (f.part !== 'dates') return f.text === g.text;
  const x = a.dates[f.at], y = b.dates[g.at];
  if (!both(x.entity, y.entity) || x.is_target !== y.is_target) return false;
  if (x.is_target) return x.event_key === y.event_key && x.start_date === y.start_date && x.end_date === y.end_date;
  const topic = (cs: Changeset, k: Fact) => big(kb, cs, k, () => false), negative = (s: string) => /\b(refus\w*|reject\w*|den(?:y|ied|ies)|revok\w*|withdr[ae]w\w*|shut\w*|clos\w*|cancel\w*|halt\w*|abandon\w*|suspend\w*|stop\w*|ceas\w*|decommission\w*)\b/i.test(s);
  return x.event_type === y.event_type && topic(a, f) === topic(b, g) && negative(x.label) === negative(y.label) && x.start_date <= y.end_date && y.start_date <= x.end_date && told(kb, x.label, [y.label, nameIn(kb, b, y.entity), ...g.sources.map(s => s.quote)].join(' '))
    // and the other way round, as either label may be the one that is saved
    && told(kb, y.label, [x.label, nameIn(kb, a, x.entity), ...f.sources.map(s => s.quote)].join(' '));
}
/** The facts of a waiting change that say what this one says. */
export const matching = (kb: KnowledgeBase, cs: Changeset, f: Fact, h: HeldChange): Fact[] => (h.confirm ? factsOf(kb, h.change).filter(g => same(kb, cs, f, h.change, g)) : []);

/** A figure only one of the two pages gives is not confirmed, so it is left off. Then both pages are cited. */
function join(kb: KnowledgeBase, cs: Changeset, f: Fact, h: HeldChange, g: Fact, known: boolean) {
  const x = (cs[f.part] as { sources?: string[] }[])[f.at], y = (h.change[g.part] as unknown[])[g.at];
  const bare = (mine: object | undefined, theirs: object | undefined, keys: readonly string[]) => { for (const k of keys) if (mine && typeof (mine as Record<string, unknown>)[k] === 'number' && typeof (theirs as Record<string, unknown> | undefined)?.[k] !== 'number') (mine as Record<string, unknown>)[k] = null; };
  // of two pages the one on a site relied on before has the last word on everything they were not compared on
  const take = (mine: object | null | undefined, theirs: object | null | undefined, keys: string[]) => { if (mine) for (const k of keys) { const v = (theirs as Record<string, unknown> | null | undefined)?.[k]; if (v !== undefined || k in mine) (mine as Record<string, unknown>)[k] = v ?? null; } };
  if (f.part === 'links') {
    const p = cs.links[f.at].properties, q = h.change.links[g.at].properties;
    // so many tonnes and so many pounds cannot be compared
    if (p && (p.volume_unit ?? null) !== (q?.volume_unit ?? null)) Object.assign(p, { min_volume: null, max_volume: null, volume_unit: null });
    if (!known) take(p, q, ['scope_note', 'status_note', 'start_date', 'end_date', 'date_precision', 'market_segment', 'program_round', 'round_stage']);
    // its title may add a post this page does not give: then only the posts both give are saved, in plain words of our own
    const at = nameIn(kb, cs, cs.links[f.at].to), mine = seats(p?.role_title, at);
    if (!known && p && mine.length) { if (seats(q?.role_title, at).every(j => mine.includes(j))) take(p, q, ['role_title']); else { const t = `${ACTING.test(p.role_title ?? '') ? 'interim ' : ''}${mine.join(' and ')}`; p.role_title = t[0].toUpperCase() + t.slice(1); } }
    else if (!known) take(p, q, ['role_title']);
  }
  if (!known && f.part === 'link_edits') take(cs.link_edits[f.at].properties, h.change.link_edits[g.at].properties, ['scope_note', 'status_note', 'start_date', 'end_date', 'date_precision']);
  if (!known && f.part === 'dates') take(cs.dates[f.at], h.change.dates[g.at], ['label', 'start_date', 'end_date', 'date_precision']);
  if (!known && f.part === 'entities') { const x = cs.entities[f.at], y = h.change.entities[g.at]; for (const k of ['description', 'location', 'status', 'listing', 'tags'] as const) if (y[k] === undefined) delete x[k]; else Object.assign(x, { [k]: structuredClone(y[k]) }); }
  if (f.part === 'links' || f.part === 'link_edits') bare((x as { properties?: object }).properties, (y as { properties?: object }).properties, NUMBERS);
  if (f.part === 'entities') bare(cs.entities[f.at].financing_details ?? undefined, h.change.entities[g.at].financing_details ?? undefined, WORTH);
  for (const s of g.sources) {
    const had = cs.sources.find(z => z.url === s.url && z.quote === s.quote), ref = had?.ref ?? `second${cs.sources.length + 1}`;
    if (!had) cs.sources.push({ ...s, ref });
    if (Array.isArray(x.sources) && !x.sources.includes(ref)) x.sources.push(ref);
  }
  Object.assign(f, factsOf(kb, cs).find(z => z.part === f.part && z.at === f.at));
}

/**
 * Whether a fact has to wait, and what it is about. Null when it is small, first-hand, or now has two sources; then the
 * change in hand cites both. `repeats` when it waits already and this page only passes on the same report.
 */
export function needsBacking(kb: KnowledgeBase, cs: Changeset, f: Fact, url: string, known: boolean, b: Backing, relies: (url: string) => boolean): { topic: string; repeats: boolean } | null {
  const topic = big(kb, cs, f, b.supply);
  if (!topic || firstHand(kb, cs, f, url, known, b.text)) return null;
  const alike = b.waiting.flatMap(h => matching(kb, cs, f, h).map(g => ({ h, g })));
  // two sites nobody has relied on before are not enough between them
  const other = alike.find(({ h, g }) => apart(h, g, url, b.text) && (known || relies(h.confirm!.url)));
  if (!other) return { topic, repeats: alike.length > 0 };
  join(kb, cs, f, other.h, other.g, known);
  return null;
}

/** What to remember about facts that wait: where they were read, and what to search for. */
export function reread(kb: KnowledgeBase, cs: Changeset, facts: Fact[], waits: Map<Fact, string>, url: string, text: string): NonNullable<HeldChange['confirm']> {
  const f = facts.find(x => waits.has(x)) ?? facts[0], n = (id: string) => nameIn(kb, cs, id).replace(/\s*\([^)]*\)/g, ''), who = parties(kb, cs, f).slice(0, 2).map(n).join(' ');
  const l = f.part === 'links' ? cs.links[f.at] : null, r = f.part === 'link_edits' ? kb.relationships.find(x => x.id === cs.link_edits[f.at].link) : null, topic = waits.get(f) ?? '';
  const search = l ? `${n(l.from)} ${l.properties?.role_title ?? relHuman(l.type)} ${n(l.to)}` : r ? `${n(r.from_id)} ${r.type === 'WORKS_AT' ? 'leaves' : relHuman(r.type)} ${n(r.to_id)}` : f.part === 'dates' ? `${who} ${cs.dates[f.at].label}` : f.part === 'entities' ? n(cs.entities[f.at].id) : `${who} ${topic}`;
  return { url, origins: origins(url, text), what: facts.filter(x => waits.has(x)).map(x => x.text.slice(0, 220)).join('; ').slice(0, 600), search: search.slice(0, 200) };
}
