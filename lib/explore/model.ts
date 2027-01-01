/**
 * Everything the research holds as items, and every link between them, looked up once.
 * An item is anything with a page of its own. A link is written once and read from both ends, so each end has its own words.
 */
import { ahead, hostOf, type Dated, type DeskModel } from '@/lib/desk/model';
import type { Desk, Fact, Near, Profile, Src, Theme, Thing } from '@/lib/desk/types';
import type { IconName, MarkName } from './icons';
import { holds, noteOf, wordsOf } from './ties';

export type Kind = 'theme' | 'idea' | 'belief' | 'company' | 'topic' | 'fact' | 'signal' | 'date' | 'gov' | 'place' | 'person' | 'forecast' | 'lead' | 'quote' | 'cause';
export interface Item {
  key: string; kind: Kind; id: string; icon: IconName; /** What it is, in a word or two. */ word: string;
  /** Short enough for a badge. */ name: string; /** Its own words, where the name is a short one. */ full: string;
  about?: string; ticker?: string; site?: string; on?: string; themes: Near; path: string;
}
/** What a group of links has in common. It decides the heading, the colour and the mark. */
export type Group = 'bull' | 'bear' | 'supports' | 'contradicts' | 'more' | 'less' | 'facts' | 'agree' | 'disagree' | 'supply' | 'own' | 'fund' | 'comp' | 'rules' | 'also' | 'ideas' | 'where' | 'forecasts' | 'quotes' | 'dates' | 'mentions';
/** One link as seen from one end: `say` reads from here to the other item, `back` from the other item to here. */
export interface Link { to: string; say: string; back: string; group: Group; /** A heading that says exactly what this kind of link leads to. */ head?: string; note?: string; /** It ended, or it has not started. */ when?: 'past' | 'plan' }
/** What one fact does to one item. */
export interface Effect { on: string; word: string; mark: MarkName; group: Group; /** The colour of its badge. */ tone: Group }

export const GROUPS: Record<Group, { /** For small counts. */ short: string; title: string; mark: MarkName | IconName }> = {
  bull: { short: 'Bullish', title: 'Bullish facts', mark: 'bull' }, bear: { short: 'Bearish', title: 'Bearish facts', mark: 'bear' },
  supports: { short: 'Supports', title: 'Facts that support it', mark: 'supports' }, contradicts: { short: 'Contradicts', title: 'Facts that contradict it', mark: 'contradicts' },
  more: { short: 'More pressure', title: 'News of shortage or risk', mark: 'more' }, less: { short: 'Less pressure', title: 'News of relief', mark: 'less' },
  facts: { short: 'Other facts', title: 'Other facts', mark: 'fact' },
  agree: { short: 'Agree', title: 'Who agrees', mark: 'supports' }, disagree: { short: 'Disagree', title: 'Who disagrees', mark: 'contradicts' },
  supply: { short: 'Buyers, suppliers', title: 'Customers and suppliers', mark: 'truck' }, own: { short: 'Tenants, sites', title: 'Tenants and sites', mark: 'key' },
  fund: { short: 'Owners, money', title: 'Owners and money', mark: 'money' }, comp: { short: 'Companies, people', title: 'Companies and people', mark: 'company' },
  rules: { short: 'Government, rules', title: 'Government and rules', mark: 'law' }, also: { short: 'Also linked', title: 'Also linked', mark: 'link' },
  ideas: { short: 'Ideas, topics', title: 'Ideas and topics', mark: 'topic' }, where: { short: 'Location', title: 'Location', mark: 'place' }, forecasts: { short: 'Forecasts', title: 'Forecasts by others', mark: 'forecast' },
  quotes: { short: 'Quotes', title: 'What people said', mark: 'quote' }, dates: { short: 'Dates', title: 'Dates', mark: 'date' }, mentions: { short: 'Mentions', title: 'What it mentions', mark: 'link' },
};
export const ORDER = Object.keys(GROUPS) as Group[];
export const FACTS: Group[] = ['bull', 'bear', 'supports', 'contradicts', 'more', 'less', 'facts'];

/** The kinds that have a list, in the order of the menu. */
export const LISTS: { kind: Kind; path: string; label: string; icon: IconName; /** What one of them is, for the page that explains it all. */ what: string }[] = [
  { kind: 'theme', path: 'themes', label: 'Themes', icon: 'theme', what: 'A broad field that groups many topics' },
  { kind: 'idea', path: 'ideas', label: 'Ideas', icon: 'idea', what: 'One claim and the stock that could gain from it, with facts on both sides' },
  { kind: 'belief', path: 'beliefs', label: 'Beliefs', icon: 'belief', what: 'A broad view of the future that people can share or dispute' },
  { kind: 'company', path: 'companies', label: 'Companies', icon: 'company', what: 'A business, on the stock market or private' },
  { kind: 'topic', path: 'topics', label: 'Topics', icon: 'topic', what: 'One specific thing we follow, because business depends on it' },
  { kind: 'fact', path: 'facts', label: 'News and facts', icon: 'news', what: 'One thing that happened or was found, with its source' },
  { kind: 'signal', path: 'signals', label: 'Signals', icon: 'signal', what: 'What all the news on one topic adds up to' },
  { kind: 'date', path: 'dates', label: 'Dates', icon: 'date', what: 'A coming day when something is decided or published' },
  { kind: 'gov', path: 'government', label: 'Government', icon: 'gov', what: 'A country, a public agency, a program or a law' },
  { kind: 'place', path: 'places', label: 'Places', icon: 'place', what: 'A mine, a plant, a port or a city' },
  { kind: 'person', path: 'people', label: 'People', icon: 'person', what: 'A leader, founder, official or researcher. Only their work' },
  { kind: 'forecast', path: 'forecasts', label: 'Forecasts', icon: 'forecast', what: 'What somebody else expects by a certain day. Not our view' },
];

export const OF: Record<Thing['type'], [Kind, IconName, string]> = {
  company: ['company', 'company', 'Company'], topic: ['topic', 'topic', 'Topic'], person: ['person', 'person', 'Person'], facility: ['place', 'place', 'Place'],
  agency: ['gov', 'gov', 'Public agency'], program: ['gov', 'gov', 'Government program'], country: ['gov', 'gov', 'Country'], law: ['gov', 'law', 'Law'],
};
/** Places by what they are for. The first that fits counts. Whatever no words are known for is under Other. */
const SITES = [['cities', 'Cities', /city|district/i], ['mines', 'Mines', /\bmin(e|ing)\b|deposit|lithium field/i], ['ports', 'Ports and seas', /port$|\bsea\b|canal|river|lake|cargo/i], ['energy', 'Energy', /oil|gas|nuclear|\bdam\b|battery storage|refinery|pipeline|helium/i], ['factories', 'Factories', /plant$|factory|shipyard/i], ['other', 'Other', /^/]] as const;
export type SiteSort = (typeof SITES)[number][0];
export const SITE_SORTS = SITES.map(([id, label]) => ({ id, label }));
export const siteSort = (x: Explore, i: Item): SiteSort => SITES.find(([, , fits]) => fits.test(x.m.thing.get(i.id)?.kind ?? ''))![0];
/** A city says where someone has an office. Nothing is made or shipped there, so it never stands for the places. */
export const isCity = (x: Explore, i: Item) => i.kind === 'place' && siteSort(x, i) === 'cities';
/** How each word for an effect on a topic looks. */
const HOW: Record<string, MarkName> = { shortage: 'shortage', progress: 'progress', 'supply risk': 'risk', 'risk up': 'risk', 'supply up': 'up', 'supply down': 'down', 'demand up': 'up', 'demand down': 'down', 'price up': 'up', 'price down': 'down', 'risk down': 'down' };
/** Colours are read by somebody who looks for a place to invest in the thing named. Green points to it, red away from it. Amber says tight or at risk, which can be an opening or a problem, and blue that there is more of it. Who wins from an amber one is never guessed: where an idea says so, its Bullish or Bearish badge comes first. */
const TONE: Record<string, Group> = { 'demand up': 'bull', 'price up': 'bull', 'risk down': 'bull', progress: 'bull', 'demand down': 'bear', 'price down': 'bear', shortage: 'more', 'supply down': 'more', 'supply risk': 'more', 'risk up': 'more', 'supply up': 'less' };
/** Interest, prices in the shops and tariffs: nobody sells them, and everybody pays them. */
const COST: Record<string, Group> = { 'price up': 'more', 'price down': 'less' };

/** Where a company, topic or other thing is among the items. */
export const keyOf = (m: DeskModel, id: string) => `${OF[m.thing.get(id)!.type][0]}:${id}`;
/** The badge for what happens to a topic. A word we do not know gets no colour of its own. */
export function look(theme: Near | undefined, word: string, other: Group = 'facts'): { mark: MarkName; tone: Group } {
  const w = word.toLowerCase();
  return { mark: HOW[w] ?? 'changed', tone: (theme?.economy === 'main' && COST[w]) || TONE[w] || other };
}

export interface Explore {
  m: DeskModel; d: Desk;
  item: Map<string, Item>; links: Map<string, Link[]>; effects: Map<string, Effect[]>;
  /** All items of a kind, the most linked first; facts newest first, dates and themes in their own order. */
  all: Record<Kind, Item[]>;
  /** The few broad themes, if there are any, and the themes that items are sorted into. */
  broad: Theme[]; themes: Theme[]; dated: Map<string, Dated>; profile: Map<string, Profile>;
}

export const clip = (s: string, n: number) => (s.length <= n ? s : `${s.slice(0, n).replace(/\s+\S*$/, '').replace(/[,;:]$/, '')}…`);
/** The start of a long name, up to its first comma or stop. */
const start = (s: string) => clip(s.split(/[,;:.](?=\s|$)/)[0], 42);
/** A company the way people say it: without the legal form at the end or "The" at the start. */
export const said = (s: string) => s.replace(/^The /, '').replace(/(,? (Inc|Incorporated|Corporation|Corp|Limited|Ltd|LLC|PLC|plc|N\.V|S\.A|SE|AG|& Co|Company)\.?)+$/, '');
export const slug = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
export const key = (kind: Kind, id: string) => `${kind}:${id}`;

const made = new WeakMap<DeskModel, Explore>();
export function explore(m: DeskModel): Explore {
  let x = made.get(m);
  if (!x) made.set(m, x = build(m));
  return x;
}

function build(m: DeskModel): Explore {
  const { d } = m, item = new Map<string, Item>(), links = new Map<string, Link[]>(), effects = new Map<string, Effect[]>();
  /** What belongs to a theme belongs to the broad theme around it as well. */
  const around = new Map(d.themes.filter(t => t.in).map(t => [t.id, t.in!])), near3 = { main: 0, in: 1, also: 2 };
  const widen = (near: Near) => { const out = { ...near }; for (const [t, how] of Object.entries(near)) { const b = around.get(t); if (b && !(out[b] && near3[out[b]] <= near3[how])) out[b] = how; } return out; };
  const add = (i: Item) => { item.set(i.key, around.size ? { ...i, themes: widen(i.themes) } : i); };
  const at = (id: string) => (m.thing.has(id) ? key(OF[m.thing.get(id)!.type][0], id) : m.idea.has(id) ? key('idea', id) : null);
  /** The kind is in the key, so nothing needs looking up twice. */
  const kindOf = (k: string) => k.slice(0, k.indexOf(':')) as Kind;
  const push = (from: string, l: Link) => { const had = links.get(from); if (!had) links.set(from, [l]); else if (!had.some(o => o.to === l.to && o.say === l.say && o.group === l.group)) had.push(l); };
  const tie = (a: string | null, b: string | null, say: string, back: string, ga: Group, gb: Group, more: { heads?: [string, string]; note?: string; when?: Link['when'] } = {}) => {
    if (!a || !b || a === b || !item.has(a) || !item.has(b)) return;
    const { heads, ...rest } = more, name = (s: string, k: string) => s.replace('{name}', item.get(k)!.name);
    push(a, { to: b, say, back, group: ga, ...(heads && { head: name(heads[0], a) }), ...rest });
    push(b, { to: a, say: back, back: say, group: gb, ...(heads && { head: name(heads[1], b) }), ...rest });
  };

  // ── items ──
  const role = new Map(d.voices.people.map(p => [p.id, p.role]));
  for (const t of d.themes) add({ key: key('theme', t.id), kind: 'theme', id: t.id, icon: 'theme', word: 'Theme', name: t.name, full: t.name, about: t.about, themes: { [t.id]: 'main' }, path: `themes/${t.id}` });
  for (const t of d.world.things) {
    const [kind, icon, word] = OF[t.type];
    add({ key: key(kind, t.id), kind, id: t.id, icon, word: t.kind ?? word, name: t.type === 'company' ? said(t.name) : t.name, full: t.name, about: t.about ?? role.get(t.id), ticker: t.ticker, site: t.site, themes: t.themes ?? {}, path: `entities/${t.id}` });
  }
  for (const i of m.idea.values()) add({ key: key('idea', i.id), kind: 'idea', id: i.id, icon: 'idea', word: 'Idea', name: i.short ?? start(i.title), full: i.title, about: i.claim, themes: i.themes ?? {}, path: `ideas/${i.id}` });
  for (const l of d.ideas.leads) add({ key: key('lead', l.id), kind: 'lead', id: l.id, icon: 'lead', word: 'Lead', name: l.short ?? start(l.title), full: l.title, about: l.claim, on: l.on, themes: l.themes ?? {}, path: `leads/${l.id}` });
  for (const g of d.grades) add({ key: key('belief', g.id), kind: 'belief', id: g.id, icon: 'belief', word: 'Belief', name: g.short ?? start(g.says), full: g.says, themes: g.themes ?? {}, path: `beliefs/${g.id}` });
  for (const c of d.calls) add({ key: key('forecast', c.id), kind: 'forecast', id: c.id, icon: 'forecast', word: 'Forecast', name: c.short ?? clip(c.says, 42), full: c.says, on: c.by, themes: c.themes ?? {}, path: `forecasts/${c.id}` });
  for (const f of m.fact.values()) add({ key: key('fact', f.id), kind: 'fact', id: f.id, icon: others(f) ? 'forecast' : f.kind === 'event' ? 'news' : 'fact', word: others(f) ? 'Forecast by others' : f.kind === 'event' ? 'News' : 'Fact', name: f.title ?? start(f.text), full: f.text, on: f.on, themes: f.themes ?? {}, path: `facts/${f.id}` });
  for (const q of d.voices.quotes) add({ key: key('quote', q.id), kind: 'quote', id: q.id, icon: 'quote', word: 'Quote', name: `“${clip(q.words, 60)}”`, full: `“${q.words}”`, on: q.on, themes: q.themes ?? {}, path: `entities/${q.who}` });
  const slugs = new Set<string>(), dateKeys = new Map<Dated, string>();
  m.dates.forEach((x, n) => {
    const src = d.dates[+x.key.slice(1)], { short } = x;
    let id = `${x.on}-${slug(short ?? x.what).slice(0, 48)}`;
    if (slugs.has(id)) id += `-${n}`;
    slugs.add(id);
    add({ key: key('date', id), kind: 'date', id, icon: 'date', word: 'Date', name: short ?? start(x.what), full: x.what, on: x.on, themes: src && x.kind === 'event' ? src.themes ?? {} : x.idea ? m.idea.get(x.idea)!.themes ?? {} : {}, path: `dates/${id}` });
    dateKeys.set(x, key('date', id));
  });
  for (const n of d.needs) { const t = m.thing.get(n.thing); if (t) add({ key: key('signal', t.id), kind: 'signal', id: t.id, icon: 'signal', word: 'Signal', name: t.name, full: t.name, themes: t.themes ?? {}, path: `entities/${t.id}` }); }
  for (const c of new Set(d.facts.map(f => f.cause))) if (c) add({ key: key('cause', slug(c)), kind: 'cause', id: slug(c), icon: 'cause', word: 'Cause', name: c, full: c, themes: {}, path: `facts?cause=${slug(c)}` });

  // ── how the world is tied together ──
  const verbs = d.world.verbs;
  const groupFor = (self: Kind, other: Kind, type: string, out: boolean): Group => {
    if (type === 'BASED_IN' || type === 'IN_COUNTRY') return 'where';
    if (self === 'topic') return !out && (type === 'MEETS' || type === 'WORKS_ON') ? 'supply' : 'also';
    if (other === 'topic') return 'ideas';
    if (self === 'person' || other === 'person') return 'comp';
    if (['RENTS_FROM', 'TENANT_OF', 'SITED_AT'].includes(type)) return 'own';
    const cat = verbs[type].cat;
    if (cat === 'regulatory' || ['PART_OF', 'WAITS_FOR', 'EXPOSED_TO'].includes(type) && (self === 'gov' || other === 'gov')) return 'rules';
    if (cat === 'ownership' || cat === 'funding' || type === 'SELECTED' || type === 'PART_OF') return 'fund';
    return cat === 'supply' || cat === 'demand' ? 'supply' : 'comp';
  };
  const meets = new Set(d.world.ties.filter(t => t.type === 'MEETS').map(t => `${t.from} ${t.to}`));
  for (const t of d.world.ties) {
    const a = at(t.from), b = at(t.to), v = verbs[t.type];
    // whoever supplies something also works on it, so that says nothing new
    if (!a || !b || (t.type === 'WORKS_ON' && meets.has(`${t.from} ${t.to}`))) continue;
    const [say, back] = wordsOf(t, v);
    tie(a, b, say, back, groupFor(kindOf(a), kindOf(b), t.type, true), groupFor(kindOf(b), kindOf(a), t.type, false), { /* a heading such as “Investors in” would claim what is only planned */ heads: holds(t) ? v.heads : undefined, note: noteOf(t), when: t.state === 'historical' ? 'past' : t.state === 'confirmed' ? undefined : 'plan' });
  }
  for (const i of m.idea.values()) {
    const k = key('idea', i.id);
    if (i.company) tie(k, at(i.company), 'a bet on', 'stock behind', 'comp', 'ideas');
    i.needs.forEach(n => tie(k, at(n), 'about', 'topic of', 'ideas', 'ideas'));
    i.beliefs.forEach(b => tie(k, key('belief', b), 'based on', 'behind', 'ideas', 'ideas'));
    if (i.lead) tie(k, key('lead', i.lead), 'came from', 'led to', 'ideas', 'ideas');
  }
  for (const l of d.ideas.leads) {
    if (l.need) tie(key('lead', l.id), at(l.need), 'about', 'topic of', 'ideas', 'ideas');
    l.companies.forEach(c => tie(key('lead', l.id), at(c), 'points to', 'named in', 'comp', 'ideas'));
  }
  const compass = new Map(d.compass.beliefs.map(b => [b.id, b]));
  for (const g of d.grades) {
    const k = key('belief', g.id);
    compass.get(g.id)?.needs.forEach(n => tie(k, at(n), g.id.startsWith('d-') ? 'about' : 'points to', 'topic of', 'ideas', 'ideas'));
    g.from.forEach(b => tie(k, key('belief', b), 'built from', 'part of', 'ideas', 'ideas'));
    for (const t of g.takes ?? []) {
      const c = d.calls.find(o => o.id === t.on), on = t.on && (c ? key('forecast', c.id) : m.idea.has(t.on) ? key('idea', t.on) : m.fact.has(t.on) ? key('fact', t.on) : key('belief', t.on)), yes = t.side === 'agree', two = on && on.startsWith('belief:');
      if (!on) continue;
      tie(on, k, yes ? 'agrees with' : 'conflicts with', yes ? (two ? 'agrees with' : 'supported by') : 'conflicts with', t.side, t.side, { note: t.why });
    }
  }
  for (const c of d.calls) {
    const k = key('forecast', c.id);
    tie(k, at(c.who), 'made by', 'predicts', 'comp', 'forecasts');
    c.about.forEach(a => tie(k, at(a), 'about', 'topic of', 'ideas', 'forecasts'));
    c.would.forEach(w => tie(k, w.idea ? key('idea', w.idea) : key('belief', w.belief!), w.how === 'helps' ? 'would help' : 'would hurt', w.how === 'helps' ? 'helped by' : 'hurt by', 'ideas', 'forecasts', { note: w.why }));
  }
  for (const q of d.voices.quotes) {
    const k = key('quote', q.id), who = at(q.who);
    tie(who, k, 'said', 'said by', 'quotes', 'comp');
    q.about.forEach(a => tie(k, at(a), 'about', 'topic of', 'ideas', 'quotes'));
    q.sides.forEach(s => tie(who, key('belief', s.belief), s.side === 'agree' ? 'agrees with' : 'disagrees with', s.side === 'agree' ? 'shared by' : 'disputed by', s.side, s.side));
  }
  for (const [x, k] of dateKeys) {
    if (!item.has(k)) continue;
    const src = x.kind === 'event' ? d.dates[+x.key.slice(1)] : undefined;
    new Set([...(src?.about ?? x.about), ...(x.idea ? [x.idea] : [])]).forEach(a => tie(k, at(a), 'date for', 'waits for', 'mentions', 'dates'));
  }

  // ── what each fact does, and to what ──
  const effect = (f: string, on: string | null, word: string, mark: MarkName, group: Group) => {
    if (!on || !item.has(on) || !m.fact.has(f)) return;
    const had = effects.get(f) ?? [];
    if (!had.some(e => e.on === on && e.word === word)) effects.set(f, [...had, { on, word, mark, group, tone: look(m.thing.get(item.get(on)!.id)?.themes, word, group).tone }]);
  };
  // good or bad for a company is one question, whether it speaks for a claim is another, so an idea without a stock only has the second
  const stock = (f: string, co: string | null, good: boolean, idea?: string) => {
    if (!co || !item.has(co)) return;
    const word = good ? 'Bullish' : 'Bearish', g = good ? 'bull' as const : 'bear' as const, fk = key('fact', f), say = `${word.toLowerCase()} for`;
    effect(f, co, word, g, g);
    for (const k of [co, ...(idea ? [idea] : [])]) if (!links.get(fk)?.some(l => l.to === k && l.group === g)) tie(fk, k, k === co ? say : `${say} ${item.get(co)!.name} in`, `${word.toLowerCase()} fact`, g, g);
  };
  const sides = (k: string, x: { for: string[]; against: string[] }) => { for (const [side, word, g] of [['for', 'Supports', 'supports'], ['against', 'Contradicts', 'contradicts']] as const) for (const f of x[side]) { effect(f, k, word, g, g); tie(key('fact', f), k, word.toLowerCase(), side === 'for' ? 'supported by' : 'contradicted by', g, g); } };
  for (const i of m.idea.values()) {
    const k = key('idea', i.id), co = i.company ? at(i.company) : null;
    if (co) { i.for.forEach(f => stock(f, co, true, k)); i.against.forEach(f => stock(f, co, false, k)); } else sides(k, i);
  }
  for (const f of d.facts) { f.bullish?.forEach(c => stock(f.id, at(c), true)); f.bearish?.forEach(c => stock(f.id, at(c), false)); }
  for (const i of m.idea.values()) if (i.company) sides(key('idea', i.id), { for: i.supports ?? [], against: i.contradicts ?? [] });
  d.grades.forEach(g => sides(key('belief', g.id), g));
  d.calls.forEach(c => sides(key('forecast', c.id), c));
  const moves = [...d.needs.flatMap(n => n.events.map(e => ({ ...e, thing: n.thing }))), ...d.facts.flatMap(f => (f.does ?? []).map(e => ({ ...e, fact: f.id })))];
  for (const e of moves) {
    const presses = e.way === 'presses', word = e.how?.split(',')[0].trim() || (presses ? 'More pressure' : 'Less pressure'), g = presses ? 'more' as const : 'less' as const;
    effect(e.fact, at(e.thing), word, HOW[word.toLowerCase()] ?? g, g);
    tie(key('fact', e.fact), at(e.thing), word.toLowerCase(), word.toLowerCase(), g, g);
  }
  d.ideas.leads.forEach(l => sides(key('lead', l.id), l));
  /** A plain mention, unless the fact already says more about the item. */
  const mention = (f: string, k: string | null, say = 'mentions', back = 'mentioned in') => { const fk = key('fact', f); if (k && !links.get(fk)?.some(l => l.to === k)) tie(fk, k, say, back, 'mentions', others(m.fact.get(f)) ? 'forecasts' : 'facts'); };
  for (const i of m.idea.values()) i.market.forEach(f => mention(f, key('idea', i.id), 'read for', 'also read'));
  for (const l of d.ideas.leads) l.market.forEach(f => mention(f, key('lead', l.id), 'read for', 'also read'));
  for (const g of d.grades) g.parts.forEach(p => p.facts.forEach(f => mention(f, key('belief', g.id), 'counted for', 'graded with')));
  for (const c of d.calls) c.checks.forEach(k => mention(k.fact, key('forecast', c.id), 'checked for', 'checked with'));
  for (const f of m.fact.values()) { f.about.forEach(a => mention(f.id, at(a))); if (f.cause) mention(f.id, key('cause', slug(f.cause)), 'caused by', 'behind'); }

  // ── order: most linked first, except where time decides ──
  const n = (k: string) => links.get(k)?.length ?? 0, rank = new Map(ORDER.map((g, i) => [g, i]));
  for (const l of links.values()) l.sort((a, b) => rank.get(a.group)! - rank.get(b.group)! || byWhen(item.get(a.to)!, item.get(b.to)!, m) || n(b.to) - n(a.to) || item.get(a.to)!.name.localeCompare(item.get(b.to)!.name));
  const all = Object.fromEntries([...LISTS.map(l => l.kind), 'lead', 'quote', 'cause'].map(k => [k, [] as Item[]])) as Record<Kind, Item[]>;
  for (const i of item.values()) all[i.kind].push(i);
  for (const [k, rows] of Object.entries(all)) if (k !== 'theme') rows.sort((a, b) => byWhen(a, b, m) || n(b.key) - n(a.key) || a.name.localeCompare(b.name));
  const broad = d.themes.filter(t => t.broad).sort(first), themes = d.themes.filter(t => !broad.length || t.in || !d.themes.some(o => o.in === t.id)).sort(first), place = new Map([...broad, ...themes].map((t, n) => [t.id, n]));
  all.theme.sort((a, b) => place.get(a.id)! - place.get(b.id)!);
  all.signal.sort((a, b) => m.need.get(b.id)!.score - m.need.get(a.id)!.score);
  all.date = all.date.filter(i => ahead(m, { on: i.on! }));
  return { m, d, item, links, effects, all, broad, themes, dated: new Map([...dateKeys].map(([x, k]) => [k, x])), profile: new Map(d.voices.people.map(p => [p.id, p])) };
}
/** Where the maker of a forecast stands: mostly a person, but an office or a company makes them too. */
export const maker = (x: Explore, id: string) => { const t = x.m.thing.get(id); return t ? key(OF[t.type][0], id) : ''; };
/** The item an id without its kind stands for. No two kinds that a brief can name share an id. */
export const itemOf = (x: Explore, id: string) => [maker(x, id), ...(['idea', 'lead', 'belief', 'forecast'] as const).map(k => key(k, id))].find(k => x.item.has(k));
/** What some facts do to an item. For an idea that can also be what they mean for its stock, and then the badge names the stock. */
export function effectOf(x: Explore, facts: string[], k: string): Effect | undefined {
  const all = facts.flatMap(f => x.effects.get(f) ?? []), co = stockOf(x, k);
  return all.find(e => e.on === k) ?? all.find(e => e.on === co && (e.group === 'bull' || e.group === 'bear'));
}
/** The company an idea bets on, or the company itself: whoever "bullish" and "bearish" speak about on its page. */
export const stockOf = (x: Explore, k: string): string | undefined => { const c = k.startsWith('idea:') ? x.m.idea.get(k.slice(5))?.company : undefined, co = c ? key('company', c) : k.startsWith('company:') ? k : undefined; return co && x.item.has(co) ? co : undefined; };
/** Our reading of a forecast. It weighs how near its own test is, so it is not a count of what supports it. */
export const LOOKS = { for: 'Looks likely', against: 'Looks unlikely', mixed: 'Could go either way', early: 'Too early to tell' } as const;
const first = (a: Theme, b: Theme) => a.order - b.order;
/** Facts and quotes from the newest back. Dates from the next one on, and then those that are over. */
function byWhen(a: Item, b: Item, m: DeskModel) {
  if (a.kind !== b.kind || !a.on || !b.on) return 0;
  if (a.kind === 'fact' || a.kind === 'quote' || a.kind === 'lead') return b.on.localeCompare(a.on);
  if (a.kind !== 'date') return 0;
  const x = ahead(m, { on: a.on }), y = ahead(m, { on: b.on });
  return x === y ? (x ? a.on.localeCompare(b.on) : b.on.localeCompare(a.on)) : x ? -1 : 1;
}

/** Read somewhere as somebody else's forecast. Kept apart from what is known. */
export const others = (f?: Fact) => f?.field === 'Others’ forecasts';

/** An item belongs to a theme that it is about, or that it is a part of. One that only touches it does not count. */
export const inTheme = (i: Pick<Item, 'themes'>, id?: string) => !id || i.themes[id] === 'main' || i.themes[id] === 'in';
export const themeAt = (x: Explore, id?: string) => (id ? x.item.get(key('theme', id)) : undefined);
/** Whether an open theme brings a second row of themes, those of its broad theme. */
export const second = (x: Explore, id?: string) => !!id && x.themes.some(t => t.in && (t.in === id || t.id === id));
export const themesOf = (x: Explore, i: Item) => x.themes.filter(t => inTheme(i, t.id)).sort((a, b) => +(i.themes[b.id] === 'main') - +(i.themes[a.id] === 'main') || a.order - b.order);
/** The theme an item belongs to most. A cause has none of its own, so it goes with most of its news. */
export function homeOf(x: Explore, i: Item): string | undefined {
  if (i.kind === 'theme') return i.id;
  if (i.kind !== 'cause') return themesOf(x, i)[0]?.id;
  const n = new Map<string, number>();
  for (const f of x.all.fact) { const t = x.m.fact.get(f.id)?.cause === i.name && themesOf(x, f)[0]; if (t) n.set(t.in ?? t.id, (n.get(t.in ?? t.id) ?? 0) + 1); }
  return [...n].sort((a, b) => b[1] - a[1])[0]?.[0];
}
export const linksOf = (x: Explore, k: string, ...groups: Group[]) => (x.links.get(k) ?? []).filter(l => !groups.length || groups.includes(l.group));
export const linkCount = (x: Explore, k: string) => x.links.get(k)?.length ?? 0;
/** Links to things with a name. Facts and dates are shown in places of their own. */
export const ties = (x: Explore, k: string) => linksOf(x, k).filter(l => !/^(fact|date|quote|cause):/.test(l.to));

/** The day under a sentence, with a mark where it is the day we read it and not the day it happened. */
export const seen = (f: Fact) => f.kind !== 'event';
export const source = (src?: Src[]) => (src?.[0]?.url ? { url: src[0].url, host: hostOf(src[0].url) } : null);
