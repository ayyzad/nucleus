/** How complete the data is: a rubric for the companies in it, and comparisons that show who is not in it at all. */
import type { Coverage, NameList, Total, Verdict } from '@/industries/types';
import { actors, throughCustomers, ties, type Tie } from './flow';
import { chainRead } from './invest';
import { lensGroup } from './lens';
import type { Model } from './model';
import type { Entity, Source } from './types';

/** `on`: on file. `none`: searched for, nothing public. `todo`: not on file and not searched for. `na`: does not apply. */
export type Mark = 'on' | 'none' | 'todo' | 'na';
export interface Cell { id: string; mark: Mark; note: string | null }
export interface Row { id: string; step: number; at: string | null; cells: Cell[]; todo: number; done: boolean }

export const EMPTY: Coverage = { checked: {}, lists: [], verdicts: {}, totals: [] };
/** What every company needs. The needs of its own step come on top, from the industry config. */
export const BASE = [
  { id: 'identity', label: 'Identity', ask: 'What it does, home country, and public, private or state-owned' },
  { id: 'place', label: 'Step', ask: 'A sourced link to each step it works at, running or planned' },
  { id: 'suppliers', label: 'Suppliers', ask: 'At least one named supplier' },
  { id: 'customers', label: 'Customers', ask: 'At least one named customer' },
  { id: 'money', label: 'Owner or money', ask: 'A listing, an owner, an investor or an award' },
  { id: 'next', label: 'Next date', ask: 'A dated milestone still to come' },
  { id: 'people', label: 'People', ask: 'At least one named leader' },
  { id: 'evidence', label: 'Evidence', ask: 'Two sources or more, one of them first-hand' },
] as const;
const FIRST_HAND = new Set(['sec_filing', 'press_release', 'regulatory_filing']);
/** A filing, a release, a government page or the company's own site. */
const firstHand = (s: Source, name: string) => { if (FIRST_HAND.has(s.source_type)) return true; let host = ''; try { host = new URL(s.url ?? '').hostname; } catch { return false; } return /\.gov(\.[a-z]{2})?$/.test(host) || nameKey(name).split(' ').some(w => w.length > 2 && host.replace(/[^a-z0-9]/g, '').includes(w)); };
const HOLDS = new Set(['OPERATES', 'OWNS', 'DEVELOPS_REACTOR_MODEL', 'BACKS_PROJECT', 'CONTROLS']);
const MONEY = new Set(['INVESTS_IN', 'PARTICIPATES_IN_FINANCING', 'RAISED_FINANCING', 'AWARDED_FUNDING', 'BACKS_PROJECT', 'OWNS', 'CONTROLS']);

export function rubric(m: Model): Row[] {
  const stages = chainRead(m), who = actors(m, stages), all = ties(m, who).filter(t => t.kind === 'supply'), cov = m.ind.picks.coverage ?? EMPTY;
  const last = stages.findLastIndex(s => s.kind !== 'support'), beside = (id: string) => who.get(id)!.step === -2;
  return [...who.values()].filter(a => a.step !== -1).map(x => ({ ...x, step: x.step < 0 ? x.steps[0] : x.step })).map(a => {
    const e = m.get(a.id), rels = m.rels.get(a.id)!, seen = cov.checked[a.id], stage = stages[a.step];
    const held = [e, ...rels.filter(r => r.from_id === a.id && HOLDS.has(r.type)).map(r => m.get(r.to_id)).filter(x => ['facility', 'project', 'product_model', 'company'].includes(x.entity_type))];
    const own = e.status.ownership_status, sources = new Set([...e.sources, ...rels.flatMap(r => r.sources)]);
    const has: Record<string, boolean> = {
      identity: !!e.description && !!e.location?.country_code && own !== 'unknown' && (own !== 'public' || !!e.listing?.ticker),
      place: stage.kind === 'demand' || stage.members.find(x => x.id === a.id)!.presence !== 'role',
      suppliers: all.some(t => t.to === a.id && !beside(t.from)), customers: all.some(t => t.from === a.id),
      money: !!e.listing?.ticker || own === 'government' || rels.some(r => MONEY.has(r.type) && (r.to_id === a.id || r.type === 'RAISED_FINANCING')),
      next: held.some(x => x.dates.some(d => d.end_date >= m.asOf)),
      people: rels.some(r => ['WORKS_AT', 'BOARD_MEMBER_OF'].includes(r.type) && r.properties.is_current !== false && r.modality !== 'historical'),
      evidence: sources.size > 1 && [...sources].some(s => firstHand(m.kb.sources[s], e.name)),
    };
    const skip: Record<string, string> = {};
    if (a.step === 0) skip.suppliers = 'The chain starts here.';
    if (stage.kind === 'support') skip.suppliers = 'It stands beside the chain. What it buys is not tracked.';
    if (a.step === last) skip.customers = 'The chain ends here.';
    const extra = [...new Map(a.steps.flatMap(i => m.ind.coverage?.needs[stages[i].id] ?? []).map(n => [n.id, n])).values()];
    const cell = (id: string, on: boolean): Cell => {
      const none = seen?.none?.[id], na = skip[id] ?? seen?.na?.[id];
      return on ? { id, mark: 'on', note: null } : na ? { id, mark: 'na', note: na } : none ? { id, mark: 'none', note: none } : { id, mark: 'todo', note: null };
    };
    const cells = [...BASE.map(b => cell(b.id, has[b.id])), ...extra.map(n => cell(n.id, n.has(held, rels)))], todo = cells.filter(c => c.mark === 'todo').length;
    return { id: a.id, step: a.step, at: seen?.at ?? null, cells, todo, done: !todo };
  });
}

/* ---------- Who is not in the data at all ---------- */
const NOISE = /\b(inc|incorporated|corp|corporation|co|company|ltd|limited|llc|lp|plc|sa|se|ag|ab|oy|gmbh|spa|srl|pty|jsc|nv|bv|asa|as|kk|the|group|holdings?)\b/g;
export const nameKey = (s: string) => s.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/&/g, ' and ').replace(/\([^)]*\)/g, ' ').replace(/[’']s\b/g, '').replace(/[^a-z0-9]+/g, ' ').replace(NOISE, ' ').replace(/\s+/g, ' ').trim();
const inside = (s: string) => [...s.matchAll(/\(([^)]{2,})\)/g)].map(x => x[1]);

export interface Found { name: string; entity: string | null; verdict: Verdict | null }
/** Finds a name in the data: by its own name, by the short name in brackets, or by what was decided about it. */
export function finder(m: Pick<Model, 'E'>, verdicts: Record<string, Verdict>) {
  const by = new Map<string, string>(), said = new Map(Object.entries(verdicts).map(([n, v]) => [nameKey(n), v]));
  const rank = (e: Entity) => (e.entity_type === 'company' ? 0 : ['agency', 'institution'].includes(e.entity_type) ? 1 : 2);
  for (const e of [...m.E].filter(x => !['person', 'financing_round', 'stage', 'country'].includes(x.entity_type)).sort((a, b) => rank(a) - rank(b))) for (const n of [e.name, ...inside(e.name)]) { const k = nameKey(n); if (k && !by.has(k)) by.set(k, e.id); }
  return (name: string): Found => {
    const verdict = said.get(nameKey(name)) ?? null;
    return { name, verdict, entity: verdict ? verdict.entity ?? null : [name, ...inside(name)].map(n => by.get(nameKey(n))).find(Boolean) ?? null };
  };
}

export interface Missing { name: string; steps: string[]; lists: NameList[] }
export interface ListRead { list: NameList; have: number; out: number; missing: string[] }
/** Every list against the data. A name counts once however many lists carry it. */
export function compare(m: Model): { lists: ListRead[]; missing: Missing[]; names: number; decided: number } {
  const cov = m.ind.picks.coverage ?? EMPTY, find = finder(m, cov.verdicts), miss = new Map<string, Missing>(), all = new Set<string>(), decided = new Set<string>();
  const lists = cov.lists.map((list): ListRead => {
    const r: ListRead = { list, have: 0, out: 0, missing: [] };
    for (const name of list.names) {
      const f = find(name), k = nameKey(name); all.add(k);
      if (f.entity) r.have++;
      else if (f.verdict) { r.out++; decided.add(k); }
      else { r.missing.push(name); const x = miss.get(k) ?? { name, steps: [], lists: [] }; if (!x.steps.includes(list.step)) x.steps.push(list.step); x.lists.push(list); miss.set(k, x); }
    }
    return r;
  });
  return { lists, missing: [...miss.values()].sort((a, b) => b.lists.length - a.lists.length || a.name.localeCompare(b.name)), names: all.size, decided: decided.size };
}

export interface TotalRead { total: Total; have: number; pct: number; missing: { name: string; pct: number }[]; /** The part of the world total the source itself names nobody for. */ unnamed: number }
export function totals(m: Model): TotalRead[] {
  const cov = m.ind.picks.coverage ?? EMPTY, find = finder(m, cov.verdicts);
  return cov.totals.map(total => {
    const have = total.by.filter(x => find(x.name).entity).reduce((s, x) => s + x.value, 0), named = total.by.reduce((s, x) => s + x.value, 0), pct = (n: number) => (100 * n) / total.world;
    return { total, have, pct: pct(have), missing: total.by.filter(x => !find(x.name).entity).map(x => ({ name: x.name, pct: pct(x.value) })).sort((a, b) => b.pct - a.pct), unnamed: Math.max(0, pct(total.world - named)) };
  });
}

/** One step of a player's supply line: named, not needed, looked for without result, not looked for, or its own. */
export interface Link { step: string; mark: Mark | 'own'; who: string[] }
export interface Line {
  id: string; step: number; links: Link[];
  /** `whole`: every step is named. `explained`: it breaks, and each place where it stops was searched or needs nobody. `open`: it breaks and nobody has looked. */
  state: 'whole' | 'explained' | 'open';
  /** Who the line stops at, with the reason on file. The player itself when the line runs on but skips a step; the reason is then its `line` mark. */
  stops: { id: string; side: 'back' | 'on'; why: string | null }[];
}
/**
 * Every player's line from the first step to the end user, followed the way the chain draws it. Starting halfway is
 * fine when a customer brings the material along, when the player does the earlier steps itself, or when a search found
 * nothing public. Anything else is a hole in the data.
 */
export function lines(m: Model): Line[] {
  const cfg = m.ind.coverage, stages = chainRead(m), who = actors(m, stages), all = ties(m, who).filter(t => t.kind === 'supply'), end = stages.findIndex(s => s.id === cfg?.end), cov = m.ind.picks.coverage ?? EMPTY;
  if (end < 1) return [];
  const step = (id: string) => who.get(id)?.step ?? -1, into = new Map<string, string[]>(), onto = new Map<string, string[]>();
  all.forEach(t => { into.set(t.to, [...(into.get(t.to) ?? []), t.from]); onto.set(t.from, [...(onto.get(t.from) ?? []), t.to]); });
  const last = stages.findLastIndex(s => s.kind !== 'support'), cols: { name: string; at: number[]; optional: boolean }[] = [];
  stages.slice(0, last + 1).forEach((s, i) => { const name = cfg!.either?.steps.includes(s.id) ? cfg!.either.name : s.name, had = cols.find(c => c.name === name); if (had) had.at.push(i); else cols.push({ name, at: [i], optional: !!cfg!.optional?.includes(s.id) }); });
  const walk = (from: string[], next: Map<string, string[]>, skip: string) => { const seen = new Set<string>(), todo = [...from]; while (todo.length) { const id = todo.pop()!; if (seen.has(id) || id === skip || step(id) < 0) continue; seen.add(id); todo.push(...(next.get(id) ?? [])); } return seen; };
  // a government that hands over uranium it already owns stands in for the steps before
  const stock = (id: string) => { const r = m.rels.get(id)!.find(r => r.to_id === id && r.modality !== 'historical' && ['agency', 'program'].includes(m.get(r.from_id).entity_type) && lensGroup(m.ind.lens, { type: r.type, from: r.from_id }, id) === 'upstream'); return r ? `${m.nodeById.get(r.from_id)!.short} supplies it from government stock.` : null; };
  const reason = (id: string, side: 'suppliers' | 'customers') => cov.checked[id]?.na?.[side] ?? cov.checked[id]?.none?.[side] ?? (side === 'suppliers' ? stock(id) : null);
  return [...who.values()].filter(a => a.step >= 0).map((a): Line => {
    const up = walk([...(into.get(a.id) ?? []), ...throughCustomers(all, a.id, step).map(t => t.from)], into, a.id), on = walk(onto.get(a.id) ?? [], onto, a.id);
    const at = cols.findIndex(c => c.at.includes(a.step)), done = (x: Set<string>, c: typeof cols[number]) => [...x].filter(id => who.get(id)!.steps.some(s => c.at.includes(s)));
    // an end user that buys fuel runs the reactors itself
    const runs = a.step > end && [...up].some(id => step(id) < end);
    // and one that a miner or fuel maker sells to does as well
    const users = a.step < end ? [...on].filter(id => step(id) > end) : [];
    // who the line stops at: those with no supplier, or no customer, on file
    const stopsAt = (x: Set<string>, side: 'back' | 'on') => [a.id, ...x].filter(id => !(side === 'back' ? into : onto).get(id)?.some(o => step(o) >= 0) && (side === 'back' ? Math.min(...who.get(id)!.steps.filter(s => s >= 0)) > 0 : step(id) < end)).map(id => ({ id, side, why: reason(id, side === 'back' ? 'suppliers' : 'customers') }));
    const back = stopsAt(up, 'back'), fwd = stopsAt(on, 'on');
    const links = cols.map((c, i): Link => {
      if (a.steps.some(s => c.at.includes(s)) || (runs && c.at.includes(end))) return { step: c.name, mark: 'own', who: [a.id] };
      const found = done(i < at ? up : on, c), names = found.length || !c.at.includes(end) ? found : users, need = !c.optional && (i < at || (c.at.includes(end) && a.step < end));
      if (names.length) return { step: c.name, mark: 'on', who: names };
      const ends = i < at ? back : fwd;
      return { step: c.name, who: [], mark: !need ? 'na' : (ends.length ? ends.every(s => s.why) : cov.checked[a.id]?.none?.line) ? 'none' : 'todo' };
    });
    const broken = links.filter(l => l.mark === 'todo' || l.mark === 'none'), sides = new Set(broken.map(l => (cols.findIndex(c => c.name === l.step) < at ? 'back' : 'on')));
    return { id: a.id, step: a.step, links, state: !broken.length ? 'whole' : broken.some(l => l.mark === 'todo') ? 'open' : 'explained', stops: (['back', 'on'] as const).filter(s => sides.has(s)).flatMap((side): Line['stops'] => { const x = side === 'back' ? back : fwd; return x.length ? x : [{ id: a.id, side, why: cov.checked[a.id]?.none?.line ?? null }]; }) };
  });
}

/** Puts a new reading over what is there: later marks win, a list with the same id is replaced, and nothing else is lost. */
export function merge(old: Coverage | undefined, add: Partial<Coverage>): Coverage {
  const a = old ?? EMPTY, checked = { ...a.checked };
  for (const [id, x] of Object.entries(add.checked ?? {})) checked[id] = { at: x.at, none: { ...checked[id]?.none, ...x.none }, na: { ...checked[id]?.na, ...x.na } };
  const ids = new Set(add.lists?.map(l => l.id)), key = (t: Total) => `${t.step}|${t.what}`, tk = new Set(add.totals?.map(key));
  return { checked, lists: [...a.lists.filter(l => !ids.has(l.id)), ...(add.lists ?? [])], verdicts: { ...a.verdicts, ...add.verdicts }, totals: [...a.totals.filter(t => !tk.has(key(t))), ...(add.totals ?? [])] };
}
