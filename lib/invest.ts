/** Investor analytics. Every figure is a count, a sum or a walk over sourced links; nothing is scored or predicted. */
import { roundLabel, stageLabel } from './format';
import type { Model } from './model';
import type { Entity, GEdge, Relationship } from './types';

export interface Holding { id: string; via: string[]; pct: number | null; rel: string; depth: number; fwd: boolean; /** The link it was reached by. */ key: string }

const OWN = new Set(['OWNS', 'CONTROLS']);
const ASSET = new Set(['OPERATES', 'DEVELOPS_REACTOR_MODEL', 'HOLDS_RIGHTS_TO']);

/** What a shareholder of `id` owns through it: subsidiaries, stakes, then the plants and designs they hold. */
export function lookThrough(m: Model, id: string, maxDepth = 3): Holding[] {
  const out: Holding[] = [], seen = new Set([id]);
  const walk = (at: string, via: string[], pct: number | null, depth: number, soon: boolean) => {
    if (depth > maxDepth) return;
    for (const r of m.rels.get(at) ?? []) {
      if (r.from_id !== at || seen.has(r.to_id) || !(OWN.has(r.type) || ASSET.has(r.type))) continue;
      if (m.get(r.to_id).entity_type === 'agency') continue;
      seen.add(r.to_id);
      // an operated asset keeps the holder's percentage; an unstated stake makes the product unknown
      const fwd = soon || m.isFwd(r);
      const step = OWN.has(r.type) ? r.properties.ownership_pct : 100;
      const p = pct == null || step == null ? null : (pct * step) / 100;
      out.push({ id: r.to_id, via, pct: p, rel: r.type, depth, fwd, key: r.id });
      walk(r.to_id, [...via, r.to_id], p, depth + 1, fwd);
    }
  };
  walk(id, [], 100, 1, false);
  return out;
}

export type WayKind = 'Owns' | 'Funds' | 'Supplies or buys' | 'Partners';
export interface Way { id: string; how: WayKind; detail: string; rel: Relationship | null; pct: number | null; direct: boolean; /** The link behind it, when it is a direct one. */ key?: string }
const WAY_ORDER: WayKind[] = ['Owns', 'Funds', 'Supplies or buys', 'Partners'];

function wayKind(m: Model, type: string): WayKind | null {
  if (OWN.has(type)) return 'Owns';
  if (['INVESTS_IN', 'PARTICIPATES_IN_FINANCING', 'BACKS_PROJECT', 'AWARDED_FUNDING'].includes(type)) return 'Funds';
  if (type === 'OFFTAKES_POWER_FROM' || (m.catOf(type) === 'supply' && /SUPPLIES|FABRICATES|DEPLOYS/.test(type))) return 'Supplies or buys';
  if (type === 'PARTNERS_WITH') return 'Partners';
  return null;
}

/** Listed companies connected to an unlisted one, strongest kind of link first. */
export function listedWaysIn(m: Model, id: string): Way[] {
  const best = new Map<string, Way>();
  const add = (w: Way) => {
    const cur = best.get(w.id);
    if (!cur || WAY_ORDER.indexOf(w.how) < WAY_ORDER.indexOf(cur.how)) best.set(w.id, w);
  };
  for (const l of m.E.filter(e => e.listing?.ticker && e.id !== id)) {
    const h = lookThrough(m, l.id).find(x => x.id === id);
    if (h) add({ id: l.id, how: 'Owns', pct: h.pct, detail: h.via.length ? `through ${h.via.map(v => m.get(v).name).join(', ')}` : '', rel: null, direct: !h.via.length, key: h.via.length ? undefined : h.key });
  }
  for (const r of m.rels.get(id) ?? []) {
    const other = m.get(r.from_id === id ? r.to_id : r.from_id);
    if (!other.listing?.ticker) continue;
    const how = wayKind(m, r.type);
    // a listed company below this one in the ownership chain is not a way in to it
    if (!how || (how === 'Owns' && r.from_id === id)) continue;
    add({ id: other.id, how, pct: r.properties.ownership_pct, detail: m.edgeNote(r) ?? '', rel: r, direct: true, key: r.id });
  }
  return [...best.values()].sort((a, b) => WAY_ORDER.indexOf(a.how) - WAY_ORDER.indexOf(b.how) || m.deg(b.id) - m.deg(a.id));
}

/* ---------- Capital ---------- */
export const roundName = (m: Model, id: string) => roundLabel(m.get(id).financing_details!, m.rels.get(id)!.find(r => r.type === 'RAISED_FINANCING')?.properties.start_date);
/** What to call a round or an award in a list. */
export const dealName = (m: Model, d: Deal) => (d.entity ? roundName(m, d.entity) : stageLabel(d.kind));

const FUND = new Set(['INVESTS_IN', 'PARTICIPATES_IN_FINANCING', 'BACKS_PROJECT', 'AWARDED_FUNDING']);
const isPerson = (m: Model, id: string) => m.get(id).entity_type === 'person';
const current = (r: Relationship) => r.properties.is_current !== false && r.modality !== 'historical';
/** The company behind a round, or the thing itself. */
const issuer = (m: Model, id: string) => m.get(id).financing_details?.issuer_entity_id ?? id;
const out = (m: Model, id: string, types: Set<string> | string) => m.rels.get(id)!.filter(r => r.from_id === id && (typeof types === 'string' ? r.type === types : types.has(r.type)));

/**
 * The firms a person's money link was made for. Empty means their own money.
 * A partner quoted on a round acts for the firm when that firm is in the same round (current employer first, then a former
 * one); a link that says what the person did but matches no firm in the round falls back to a firm in the same company.
 */
function actsFor(m: Model, r: Relationship): string[] {
  if (!isPerson(m, r.from_id)) return [];
  const jobs = out(m, r.from_id, 'WORKS_AT'), co = issuer(m, r.to_id);
  const same = (org: string) => out(m, org, FUND).some(x => x.to_id === r.to_id);
  const near = (org: string) => out(m, org, FUND).some(x => issuer(m, x.to_id) === co);
  for (const test of r.type === 'INVESTS_IN' || r.properties.role_title ? [same, near] : [same]) for (const now of [true, false]) {
    const hit = [...new Set(jobs.filter(j => current(j) === now && test(j.to_id)).map(j => j.to_id))];
    if (hit.length) return hit;
  }
  return [];
}

export interface Act { id: string; title: string | null; part: string | null; conf: Relationship['confidence']; sources: string[] }
/** One investor in one round (or in one company, when no round is named), with the people who acted for it. */
export interface Seat { id: string; lead: boolean; own: boolean; note: string | null; conf: Relationship['confidence']; sources: string[]; people: Act[] }

const titleAt = (m: Model, person: string, org: string) => {
  const js = out(m, person, 'WORKS_AT').filter(j => j.to_id === org), j = js.find(current) ?? js[0];
  return !j ? null : current(j) ? j.properties.role_title : [j.properties.role_title, '(no longer there)'].filter(Boolean).join(' ');
};

export function seats(m: Model, target: string): Seat[] {
  const rs = m.rels.get(target)!.filter(r => r.to_id === target && FUND.has(r.type));
  const by = new Map<string, Seat>();
  const seat = (id: string, r: Relationship, own: boolean): Seat => {
    const s: Seat = by.get(id) ?? { id, lead: false, own, note: null, conf: r.confidence, sources: [], people: [] };
    s.lead ||= !!r.properties.is_lead; s.note ??= m.scopeNote(r); s.sources = [...new Set([...s.sources, ...r.sources])];
    by.set(id, s);
    return s;
  };
  rs.filter(r => !isPerson(m, r.from_id)).forEach(r => seat(r.from_id, r, false));
  for (const r of rs.filter(x => isPerson(m, x.from_id))) {
    const firms = actsFor(m, r);
    if (!firms.length) { const s = seat(r.from_id, r, !r.properties.role_title); s.note ??= r.properties.role_title; }
    for (const f of firms) {
      const act: Act = { id: r.from_id, title: titleAt(m, r.from_id, f), part: r.properties.role_title, conf: r.confidence, sources: r.sources };
      // the firm may be on file only through another round of the same company
      (by.get(f) ?? seat(f, { ...r, sources: [], properties: { ...r.properties, scope_note: null, is_lead: null } }, false)).people.push(act);
    }
  }
  return [...by.values()].sort((a, b) => +b.lead - +a.lead || +a.own - +b.own || b.people.length - a.people.length);
}

export interface Deal {
  id: string; date: string | null; precision: Relationship['properties']['date_precision'];
  recipient: string; from: Seat[]; kind: string; amount: number | null; valuation: number | null;
  entity: string | null; note: string | null; sources: string[];
}

export function deals(m: Model): Deal[] {
  const list: Deal[] = [];
  for (const e of m.E.filter(x => x.entity_type === 'financing_round')) {
    const f = e.financing_details!;
    const rs = m.rels.get(e.id)!;
    const raised = rs.find(r => r.type === 'RAISED_FINANCING');
    list.push({
      id: e.id, entity: e.id, date: raised?.properties.start_date ?? e.dates[0]?.start_date ?? null,
      precision: raised?.properties.date_precision ?? e.dates[0]?.date_precision ?? null,
      recipient: f.issuer_entity_id, kind: f.instrument_type === 'equity_round' ? f.round_stage : f.instrument_type,
      amount: f.amount_usd, valuation: f.post_money_valuation_usd, from: seats(m, e.id),
      note: e.status.status_note, sources: [...new Set([...e.sources, ...rs.filter(r => r.type === 'RAISED_FINANCING').flatMap(r => r.sources)])],
    });
  }
  for (const r of m.R.filter(x => x.type === 'AWARDED_FUNDING')) {
    list.push({
      id: r.id, entity: null, date: r.properties.start_date, precision: r.properties.date_precision, recipient: r.to_id,
      from: [{ id: r.from_id, lead: true, own: false, note: null, conf: r.confidence, sources: r.sources, people: [] }], kind: 'government_award', amount: r.properties.amount_usd, valuation: null,
      note: m.edgeNote(r), sources: r.sources,
    });
  }
  return list.sort((a, b) => (b.date ?? '').localeCompare(a.date ?? ''));
}

/** Money from a government that has to be paid back. The record holds one kind of award, so its note says which it is. */
export const isLoan = (d: Deal) => !d.entity && /\bloan\b/i.test(d.note ?? '');

/** The years a set of deals spans, what fell in the year before the data's date, and how many have no date. */
export function period(list: Deal[], asOf: string) {
  const dated = list.filter(d => d.date).map(d => d.date!.slice(0, 4)).sort(), from = `${+asOf.slice(0, 4) - 1}${asOf.slice(4)}`;
  return { first: dated[0] ?? null, last: dated.at(-1) ?? null, undated: list.length - dated.length, year: list.filter(d => d.date && d.date > from && d.date <= asOf).reduce((s, d) => s + (d.amount ?? 0), 0) };
}

export interface Helper { id: string; title: string | null; /** The rounds a source ties them to; empty when they are only known to sit there for the firm. */ rounds: string[]; parts: { round: string | null; text: string }[]; board: string | null }
export interface Position { company: string; rounds: { id: string; lead: boolean }[]; lead: boolean; type: string; note: string | null; people: Helper[] }
export interface Backer {
  id: string; group: 'Funds' | 'Lenders' | 'Strategic' | 'Government' | 'Individuals';
  positions: Position[]; people: { id: string; title: string | null; now: boolean }[]; coInvestors: string[];
}

const memo = new WeakMap<Model, Backer[]>();
/** Everyone who puts money in, one position per company, with the people who worked on it. People count only for their own money. */
export function backers(m: Model): Backer[] {
  const hit = memo.get(m);
  if (hit) return hit;
  const by = new Map<string, Backer>();
  const groupOf = (e: Entity): Backer['group'] =>
    e.entity_type === 'person' ? 'Individuals' : e.entity_type === 'agency' || e.entity_type === 'program' ? 'Government'
      : e.roles.includes('lender') ? 'Lenders' : e.entity_type === 'investor' ? 'Funds' : 'Strategic';
  const targets = [...new Set(m.R.filter(r => FUND.has(r.type)).map(r => r.to_id))];
  for (const t of targets) for (const s of seats(m, t)) {
    const b = by.get(s.id) ?? { id: s.id, group: groupOf(m.get(s.id)), positions: [], people: [], coInvestors: [] };
    const company = issuer(m, t), round = company === t ? null : t;
    let p = b.positions.find(x => x.company === company);
    if (!p) b.positions.push(p = { company, rounds: [], lead: false, type: '', note: null, people: [] });
    if (round) p.rounds.push({ id: round, lead: s.lead });
    p.lead ||= !!round && s.lead; p.note ??= s.note;
    p.type ||= m.rels.get(t)!.find(r => r.from_id === s.id && r.to_id === t && FUND.has(r.type))?.type ?? 'INVESTS_IN';
    for (const a of s.people) {
      let h = p.people.find(x => x.id === a.id);
      if (!h) p.people.push(h = { id: a.id, title: a.title, rounds: [], parts: [], board: boardSeat(m, a.id, company) });
      if (round) h.rounds.push(round);
      if (a.part) h.parts.push({ round, text: a.part });
    }
    by.set(s.id, b);
  }
  const all = [...by.values()];
  const date = (id: string) => m.rels.get(id)!.find(r => r.type === 'RAISED_FINANCING')?.properties.start_date ?? '';
  for (const b of all) {
    // people who sit on the board for the firm but are not tied to one round
    for (const p of b.positions) {
      p.rounds.sort((x, y) => date(x.id).localeCompare(date(y.id)));
      for (const r of m.rels.get(p.company)!.filter(x => x.type === 'BOARD_MEMBER_OF' && x.to_id === p.company && !p.people.some(h => h.id === x.from_id) && out(m, x.from_id, 'WORKS_AT').some(j => j.to_id === b.id)))
        p.people.push({ id: r.from_id, title: titleAt(m, r.from_id, b.id), rounds: [], parts: [], board: boardSeat(m, r.from_id, p.company) });
    }
    const cos = new Set(b.positions.map(p => p.company));
    if (b.group !== 'Government') b.coInvestors = all.filter(o => o !== b && o.group !== 'Government' && o.positions.some(p => cos.has(p.company))).map(o => o.id);
    b.people = m.rels.get(b.id)!.filter(r => r.type === 'WORKS_AT' && r.to_id === b.id).map(r => ({ id: r.from_id, title: r.properties.role_title, now: current(r) }))
      .sort((x, y) => +y.now - +x.now);
  }
  all.sort((a, b) => b.positions.length - a.positions.length || m.get(a.id).name.localeCompare(m.get(b.id).name));
  memo.set(m, all);
  return all;
}

/** Each way money reached a company: person, firm, round, company, leaving out what is not on file. Nobody is put on a round their firm joined without them. */
export function trails(m: Model): string[][] {
  return backers(m).filter(b => b.group !== 'Government').flatMap(b => b.positions.flatMap(p => {
    if (!p.rounds.length) return p.people.length ? p.people.map(h => [h.id, b.id, p.company]) : [[b.id, p.company]];
    return p.rounds.flatMap(r => { const who = p.people.filter(h => !h.rounds.length || h.rounds.includes(r.id)); return who.length ? who.map(h => [h.id, b.id, r.id, p.company]) : [[b.id, r.id, p.company]]; });
  }));
}

export interface Stake { company: string; rounds: { id: string; lead: boolean }[]; /** The firm a person acted for; null for their own money. */ via: string | null; people: string[] }
export interface Investor { id: string; group: Backer['group']; stakes: Stake[]; staff: string[]; /** Who else is in the same companies, those met most often first. */ mates: { id: string; n: number }[] }
/** Everyone who can be looked up: each backer, and each person who put in their own money or did a deal for a firm. */
export function investors(m: Model): Investor[] {
  const all = backers(m), people = new Map<string, Stake[]>();
  const add = (id: string, s: Stake) => people.set(id, [...(people.get(id) ?? []), s]);
  for (const b of all) for (const p of b.positions) {
    if (b.group === 'Individuals') add(b.id, { company: p.company, rounds: p.rounds, via: null, people: [] });
    else if (b.group !== 'Government') p.people.forEach(h => add(h.id, { company: p.company, rounds: p.rounds, via: b.id, people: [] }));
  }
  const inIt = (company: string) => all.filter(b => b.group !== 'Government' && b.positions.some(p => p.company === company)).map(b => b.id);
  const mates = (id: string, stakes: Stake[]) => { const n = new Map<string, number>(), own = new Set([id, ...stakes.map(s => s.via)]); new Set(stakes.map(s => s.company)).forEach(c => inIt(c).filter(x => !own.has(x)).forEach(x => n.set(x, (n.get(x) ?? 0) + 1))); return [...n].map(([id, n]) => ({ id, n })).sort((a, b) => b.n - a.n || m.get(a.id).name.localeCompare(m.get(b.id).name)); };
  const firms = all.filter(b => b.group !== 'Individuals').map((b): Investor => { const stakes = b.positions.map(p => ({ company: p.company, rounds: p.rounds, via: null, people: p.people.map(h => h.id) })); return { id: b.id, group: b.group, stakes, staff: b.people.filter(p => p.now).map(p => p.id), mates: b.group === 'Government' ? [] : mates(b.id, stakes) }; });
  const count = (x: Investor) => new Set(x.stakes.map(s => s.company)).size;
  return [...firms, ...[...people].map(([id, stakes]): Investor => ({ id, group: 'Individuals', stakes, staff: [], mates: mates(id, stakes) }))].sort((a, b) => count(b) - count(a) || m.get(a.id).name.localeCompare(m.get(b.id).name));
}

function boardSeat(m: Model, person: string, company: string): string | null {
  const r = out(m, person, 'BOARD_MEMBER_OF').find(x => x.to_id === company);
  const title = r?.properties.role_title ?? 'Board member';
  return !r ? null : current(r) ? title : `Former ${title.charAt(0).toLowerCase()}${title.slice(1)}`;
}

/** "Led the deal for the firm" reads "led the deal" beside the firm's own name. */
export const partText = (t: string) => t.replace(/ for the firm\b/, '');

/** Who a company's money came from: every investor in it, the rounds they joined and the people involved. */
export const backersOf = (m: Model, company: string) => backers(m).flatMap(b => b.positions.filter(p => p.company === company).map(p => ({ id: b.id, group: b.group, p })))
  .sort((a, b) => +b.p.lead - +a.p.lead || b.p.rounds.length - a.p.rounds.length || b.p.people.length - a.p.people.length);

/**
 * A line from each investor straight to the company, for pictures. On file the money goes to a round, which hides who is behind it.
 * Whoever has a money link to the company itself already has a line. The note says which rounds.
 */
export function investorLinks(m: Model, company: string): GEdge[] {
  return backersOf(m, company).filter(b => b.group !== 'Government' && b.p.rounds.length && !m.edges.some(e => e.from === b.id && e.to === company && FUND.has(e.type))).map(b => {
    const joined = m.edges.filter(e => e.from === b.id && FUND.has(e.type) && b.p.rounds.some(r => r.id === e.to));
    return { ...(joined.find(e => !e.fwd) ?? joined[0]), id: `via-rounds:${b.id}`, to: company, type: 'INVESTS_IN', cat: m.catOf('INVESTS_IN'), note: b.p.rounds.map(r => `${roundName(m, r.id)}${r.lead ? ' (led)' : ''}`).join(', ') };
  });
}

/** Investors with nobody named, and rounds where an investor is in without a named person. */
export function unnamed(m: Model) {
  const priv = backers(m).filter(b => b.group !== 'Government' && b.group !== 'Individuals');
  return { nobody: priv.filter(b => !b.people.length).map(b => b.id), deals: deals(m).filter(d => d.entity).flatMap(d => d.from.filter(s => !s.own && !s.people.length && m.get(s.id).entity_type !== 'person').map(s => ({ round: d.id, id: s.id }))) };
}

/* ---------- Supply chain ---------- */
export type Presence = 'confirmed' | 'planned' | 'role';
export interface StageRead {
  id: string; name: string; index: number; kind: 'stage' | 'demand' | 'support';
  members: { id: string; presence: Presence }[]; confirmed: number; planned: number; role: number; listed: number;
  countries: string[]; next: string[]; gaps: string[];
}

const PLAYER = new Set(['company', 'institution', 'agency']);
const ORDER: Presence[] = ['confirmed', 'planned', 'role'];

/**
 * Players at each step.
 * confirmed: the sources confirm the link to the stage (not that output is commercial).
 * planned:   the link is planned or potential.
 * role:      tagged with the role, but no sourced link to the stage yet.
 */
export function chainRead(m: Model): StageRead[] {
  return m.lanes.map(l => {
    const members = new Map<string, Presence>();
    if (l.kind === 'demand') m.nodes.filter(n => PLAYER.has(n.type) && n.lane === l.id).forEach(n => members.set(n.id, 'confirmed'));
    else {
      const linked = m.nodes.filter(n => n.stages.some(s => s.id === l.id));
      const presence = (id: string): Presence => (m.nodeById.get(id)!.stages.find(s => s.id === l.id)!.planned ? 'planned' : 'confirmed');
      linked.filter(n => PLAYER.has(n.type)).forEach(n => members.set(n.id, presence(n.id)));
      // a plant counts only when the company behind it is not already counted here
      linked.filter(n => n.type === 'facility' && n.op !== 'blocked').forEach(n => {
        const held = m.rels.get(n.id)!.some(r => r.to_id === n.id && ['OPERATES', 'OWNS'].includes(r.type) && members.has(r.from_id));
        if (!held && !m.rels.get(n.id)!.some(r => r.type === 'BLOCKED_FROM')) members.set(n.id, presence(n.id));
      });
      m.nodes.filter(n => n.type === 'company' && !n.stages.length && !['defunct', 'blocked'].includes(n.op)
        && n.roles.some(r => m.ind.roleToLane[r] === l.id) && n.lane === l.id).forEach(n => members.set(n.id, 'role'));
    }
    const list = [...members].map(([id, presence]) => ({ id, presence }))
      .sort((a, b) => ORDER.indexOf(a.presence) - ORDER.indexOf(b.presence) || m.deg(b.id) - m.deg(a.id));
    return {
      id: l.id, name: l.name, index: l.index, kind: l.kind as StageRead['kind'], members: list,
      confirmed: list.filter(x => x.presence === 'confirmed').length, planned: list.filter(x => x.presence === 'planned').length, role: list.filter(x => x.presence === 'role').length,
      listed: list.filter(x => m.get(x.id).listing?.ticker).length,
      countries: [...new Set(list.map(x => m.get(x.id).location?.country_code).filter((c): c is string => !!c))].sort(),
      next: m.upcoming.filter(e => members.has(e.entity)).slice(0, 3).map(e => e.id),
      gaps: m.kb.open_gaps.filter(g => g.subject_ids.includes(l.id)).map(g => g.id),
    };
  });
}

export interface PersonRow {
  id: string; posts: { org: string; title: string | null; now: boolean; board: boolean }[];
  /** Companies they put their own money into. */ own: string[];
  /** Deals they worked on for a firm. */ deals: { firm: string; company: string; rounds: string[]; parts: { round: string | null; text: string }[]; board: string | null }[];
  runs: boolean;
}

/** For each person: posts now and before, their own money, and the deals they did for a firm. */
export function peopleRows(m: Model): PersonRow[] {
  const own = new Map<string, string[]>(), work = new Map<string, PersonRow['deals']>();
  for (const b of backers(m)) {
    if (b.group === 'Individuals') own.set(b.id, b.positions.map(p => p.company));
    else for (const p of b.positions) for (const h of p.people)
      work.set(h.id, [...(work.get(h.id) ?? []), { firm: b.id, company: p.company, rounds: h.parts.flatMap(x => (x.round ? [x.round] : [])), parts: h.parts, board: h.board }]);
  }
  return m.E.filter(e => e.entity_type === 'person').map(e => {
    const posts = out(m, e.id, new Set(['WORKS_AT', 'BOARD_MEMBER_OF'])).map(r => ({
      org: r.to_id, board: r.type === 'BOARD_MEMBER_OF', title: r.type === 'BOARD_MEMBER_OF' ? r.properties.role_title ?? 'Board member' : r.properties.role_title, now: current(r),
    }));
    const ds = work.get(e.id) ?? [];
    // runs something in the industry, as opposed to backing it from a firm
    const runs = posts.some(p => p.now && !p.board && m.get(p.org).entity_type !== 'investor' && !ds.some(d => d.firm === p.org));
    return { id: e.id, posts, own: own.get(e.id) ?? [], deals: ds, runs };
  }).sort((a, b) => m.deg(b.id) - m.deg(a.id));
}
