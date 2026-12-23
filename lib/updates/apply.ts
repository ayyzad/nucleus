/** Changeset in, new knowledge base out. Pure and repeatable: same input, same output, no network and no model. */
import type { EdgeProperties, Entity, KnowledgeBase, Relationship, Source } from '@/lib/types';
import type { Applied, Changeset, LogEntry, NewLink, Origin } from './types';
import { SETTABLE } from './types';

const EDGE_KEYS: (keyof EdgeProperties)[] = ['ownership_pct', 'amount_usd', 'min_volume', 'max_volume', 'volume_unit', 'unit_count', 'term_years', 'program_round', 'round_stage', 'is_lead', 'is_current', 'role_title', 'market_segment', 'start_date', 'end_date', 'date_precision', 'scope_note', 'status_note'];
const raw = (text: string, last: string) => ({ source_origin: 'primary_entry', promoted_from_ids: [] as string[], raw_text: text, [last]: null });
const uniq = <T,>(xs: T[]) => [...new Set(xs)];

/** Same page, same key: ignores the scheme, www, tracking tags, fragments and a trailing slash. */
export function urlKey(u: string): string {
  try {
    const x = new URL(u);
    [...x.searchParams.keys()].filter(k => /^(utm_|fbclid|gclid|mc_)/.test(k)).forEach(k => x.searchParams.delete(k));
    return `${x.hostname.replace(/^www\./, '')}${x.pathname.replace(/\/$/, '')}${x.search}`.toLowerCase();
  } catch { return u; }
}

export class ChangesetError extends Error {
  constructor(public problems: string[]) { super(problems.join('\n')); }
}

export function applyChangeset(input: KnowledgeBase, cs: Changeset, origin: Origin, now: string): Applied {
  const kb = structuredClone(input) as KnowledgeBase & { sources: Record<string, Source & { referenced_entity_ids: string[]; referenced_relationship_ids: string[] }> };
  const bad: string[] = [], notes: string[] = [];
  const byId = new Map(kb.entities.map(e => [e.id, e]));
  const touched = { entities: new Set<string>(), links: new Set<string>(), sources: new Set<string>() };

  // sources: reuse a page that is already cited, otherwise take the next number
  const known = new Map(Object.values(kb.sources).filter(s => s.url).map(s => [urlKey(s.url!), s.id]));
  const ref = new Map<string, string>();
  const quoteOf = new Map<string, string[]>();
  let nextSrc = Math.max(0, ...Object.keys(kb.sources).map(k => Number(k.match(/^web:(\d+)$/)?.[1] ?? 0))) + 1;
  for (const s of cs.sources) {
    if (ref.has(s.ref)) { bad.push(`Source "${s.ref}" is listed twice.`); continue; }
    if (!/^https?:\/\//.test(s.url)) { bad.push(`Source "${s.ref}" needs a web address.`); continue; }
    if (!s.quote?.trim()) bad.push(`Source "${s.ref}" needs a quote copied from the page.`);
    if (s.check === 'missing') bad.push(`Source "${s.ref}": the quoted words are not on the page.`);
    let id = known.get(urlKey(s.url));
    if (!id) {
      id = `web:${nextSrc++}`;
      kb.sources[id] = { id, source_type: s.source_type, resolution_status: 'resolved', topic_scope: '', referenced_entity_ids: [], referenced_relationship_ids: [], url: s.url, title: s.title, publisher: s.publisher, published_date: s.published_date };
      known.set(urlKey(s.url), id);
      touched.sources.add(id);
    }
    ref.set(s.ref, id);
    quoteOf.set(s.ref, [s.quote.trim()]);
  }
  /** Turns refs into ids. Ids already in the data are allowed, so an existing source can back a new fact. */
  const cite = (what: string, refs: string[] | undefined): string[] => {
    if (!refs?.length) { bad.push(`${what} has no source.`); return []; }
    return uniq(refs.flatMap(r => { const id = ref.get(r) ?? (kb.sources[r] ? r : null); if (!id) bad.push(`${what} cites "${r}", which is not in this change or in the data.`); return id ? [id] : []; }));
  };
  const words = (refs: string[] = []) => uniq(refs.flatMap(r => quoteOf.get(r) ?? [])).join(' | ');
  const need = (what: string, id: string) => { const e = byId.get(id); if (!e) bad.push(`${what} names "${id}", which is not in the data.`); return e; };

  for (const n of cs.entities) {
    if (byId.has(n.id)) { bad.push(`"${n.id}" already exists. Change its fields instead of adding it again.`); continue; }
    const twin = kb.entities.find(e => e.entity_type === n.entity_type && e.name.toLowerCase() === n.name.toLowerCase());
    if (twin) { bad.push(`${n.name} is already in the data as "${twin.id}".`); continue; }
    const person = n.entity_type === 'person', round = n.entity_type === 'financing_round';
    const e = {
      id: n.id, name: n.name, entity_type: n.entity_type, roles: uniq(n.roles), description: n.description ?? null, location: n.location ?? null,
      status: { ownership_status: person || round ? 'not_applicable' : 'unknown', operational_status: person ? 'active' : round ? 'not_applicable' : 'unknown', regulatory_status: person || round ? 'not_applicable' : 'unknown', status_note: null, ...n.status },
      listing: n.listing ?? null, domain_specs: null, financing_details: n.financing_details ?? null, metrics: [], dates: [], tags: n.tags ?? [], sources: cite(`New entry ${n.name}`, n.sources), raw: raw(words(n.sources), 'v2_record'),
    } as Entity;
    kb.entities.push(e); byId.set(e.id, e); touched.entities.add(e.id);
  }

  const fields: LogEntry['fields'] = [];
  const ORDER: Record<string, number> = { 'listing.ticker': 0 };
  for (const f of [...cs.fields].sort((a, b) => (ORDER[a.field] ?? 1) - (ORDER[b.field] ?? 1))) {
    const what = `${f.entity} ${f.field}`, e = need(what, f.entity);
    if (!(SETTABLE as readonly string[]).includes(f.field)) { bad.push(`${f.field} cannot be changed this way.`); continue; }
    const src = cite(what, f.sources);
    if (!e) continue;
    const [a, b] = f.field.split('.') as [keyof Entity, string | undefined];
    if (a === 'listing' && !e.listing) {
      if (b !== 'ticker' || !f.to) { bad.push(`${f.entity} has no ticker, so its exchange cannot be set alone.`); continue; }
      e.listing = { ticker: String(f.to), exchange: null };
      fields.push({ entity: e.id, field: f.field, from: null, to: f.to });
    } else if (a === 'listing' && b === 'ticker' && f.to === null) {
      fields.push({ entity: e.id, field: f.field, from: e.listing!.ticker, to: null });
      e.listing = null;
    } else {
      if (f.field === 'location.country_code' && f.to !== null && !/^[A-Z]{2}$/.test(String(f.to))) { bad.push(`${what} needs a two-letter country code, such as US.`); continue; }
      if (a === 'location' && !e.location) e.location = { city: null, region_or_state: null, country_code: null, scope_note: null };
      const box = (b ? e[a] : e) as Record<string, string | number | null> | null;
      if (!box) { bad.push(`${what} does not apply to ${e.name}.`); continue; }
      const k = b ?? a, from = box[k];
      if (f.from !== undefined && f.from !== from) { bad.push(`${what} is now ${JSON.stringify(from)}, not ${JSON.stringify(f.from)}. Look at the data again.`); continue; }
      if (from === f.to) { notes.push(`${what} already reads ${JSON.stringify(f.to)}.`); }
      else { box[k] = f.to; fields.push({ entity: e.id, field: f.field, from: from ?? null, to: f.to }); }
    }
    e.sources = uniq([...e.sources, ...src]);
    touched.entities.add(e.id);
  }

  let nextRel = Math.max(0, ...kb.relationships.map(r => Number(r.id.slice(1)))) + 1;
  const fill = (r: Relationship, p: Partial<EdgeProperties> = {}, over = false) => {
    for (const k of EDGE_KEYS) if (p[k] !== undefined && p[k] !== null && (over || r.properties[k] === null)) (r.properties as unknown as Record<string, unknown>)[k] = p[k];
  };
  // one post per person and organisation: a second title for the same job is the same job
  const POST = new Set(['WORKS_AT', 'BOARD_MEMBER_OF']);
  const clash = (r: Relationship, n: NewLink) => (['role_title', 'round_stage', 'program_round', 'start_date'] as const).filter(k => k !== 'role_title' || !POST.has(n.type)).some(k => n.properties?.[k] != null && r.properties[k] != null && n.properties[k] !== r.properties[k]);
  for (const n of cs.links) {
    const what = `Link ${n.from} ${n.type} ${n.to}`;
    need(what, n.from); need(what, n.to);
    const src = cite(what, n.sources);
    if (n.from === n.to) bad.push(`${what} points at itself.`);
    // the same link again adds its source to the one on file and fills blanks; it never overwrites
    const same = kb.relationships.find(r => r.from_id === n.from && r.type === n.type && r.to_id === n.to && r.modality === (n.modality ?? 'confirmed') && !clash(r, n));
    if (same) {
      same.sources = uniq([...same.sources, ...src]); fill(same, n.properties);
      const rank = { low: 0, medium: 1, high: 2 };
      if (rank[n.confidence] > rank[same.confidence]) same.confidence = n.confidence;
      touched.links.add(same.id); notes.push(`${what} was already on file as ${same.id}; its sources were added there.`);
      continue;
    }
    const r = { id: `r${String(nextRel++).padStart(3, '0')}`, from_id: n.from, type: n.type, to_id: n.to, modality: n.modality ?? 'confirmed', properties: Object.fromEntries(EDGE_KEYS.map(k => [k, null])), sources: src, confidence: n.confidence, raw: raw(words(n.sources), 'v2_record') } as unknown as Relationship;
    fill(r, n.properties);
    kb.relationships.push(r); touched.links.add(r.id);
  }
  for (const d of cs.link_edits) {
    const r = kb.relationships.find(x => x.id === d.link);
    const src = cite(`Change to link ${d.link}`, d.sources);
    if (!r) { bad.push(`Link "${d.link}" is not in the data.`); continue; }
    if (d.modality) r.modality = d.modality;
    if (d.confidence) r.confidence = d.confidence;
    fill(r, d.properties, true);
    r.sources = uniq([...r.sources, ...src]); touched.links.add(r.id);
  }

  const removed: LogEntry['removed'] = [];
  for (const x of cs.removals) {
    const r = kb.relationships.find(y => y.id === x.link);
    cite(`Removing link ${x.link}`, x.sources);
    if (!r) { bad.push(`Link "${x.link}" is not in the data.`); continue; }
    removed.push({ id: r.id, from: r.from_id, type: r.type, to: r.to_id, why: x.why });
    kb.relationships = kb.relationships.filter(y => y !== r); touched.links.delete(r.id);
  }

  const nextId = (taken: string[], stem: string) => { let i = taken.length + 1; const id = () => `${stem}${String(i).padStart(2, '0')}`; while (taken.includes(id())) i++; return id(); };
  for (const x of cs.metrics) {
    const what = `Figure ${x.metric_key} for ${x.entity}`, e = need(what, x.entity), src = cite(what, x.sources);
    if (!e) continue;
    const { entity: _, sources: refs, ...rest } = x;
    e.metrics.push({ value: null, min_value: null, max_value: null, qualifier: 'exact', as_of_date: null, as_of_precision: null, target_start_date: null, target_end_date: null, ...rest,
      id: nextId(e.metrics.map(y => y.id), `${e.id}_m`), sources: src, raw: { raw_text: words(refs), v2_metric: null } } as unknown as Entity['metrics'][number]);
    touched.entities.add(e.id);
  }
  for (const x of cs.dates) {
    const what = `Date "${x.label}" for ${x.entity}`, e = need(what, x.entity), src = cite(what, x.sources);
    if (!e) continue;
    const dup = e.dates.find(d => d.event_key === x.event_key && d.start_date === x.start_date && d.is_target === x.is_target);
    if (dup) { dup.sources = uniq([...dup.sources, ...src]); notes.push(`${what} was already on file.`); continue; }
    const { entity: _, sources: refs, ...rest } = x;
    // a target that moved is still one target
    const moved = x.is_target ? e.dates.find(d => d.event_key === x.event_key && d.is_target) : undefined;
    if (moved) { fields.push({ entity: e.id, field: `dates.${x.event_key}`, from: moved.start_date, to: x.start_date }); notes.push(`${what} was ${moved.start_date === moved.end_date ? moved.start_date : `${moved.start_date} to ${moved.end_date}`} before.`); Object.assign(moved, rest, { sources: uniq([...moved.sources, ...src]) }); touched.entities.add(e.id); continue; }
    e.dates.push({ ...rest, id: nextId(e.dates.map(y => y.id), `${e.id}_d`), sources: src, raw: { raw_text: words(refs), v2_date: null } } as unknown as Entity['dates'][number]);
    touched.entities.add(e.id);
  }

  let nextGap = Math.max(0, ...kb.open_gaps.map(g => Number(g.id.slice(4)))) + 1;
  for (const q of cs.questions) {
    q.about.forEach(id => need(`Question "${q.topic}"`, id));
    kb.open_gaps.push({ id: `gap_${String(nextGap++).padStart(2, '0')}`, subject_ids: q.about, category: q.category, priority: q.priority, topic: q.topic, research_question: q.question, raw: { raw_text: '' } } as KnowledgeBase['open_gaps'][number]);
  }
  const answered = cs.answered.flatMap(id => { const g = kb.open_gaps.find(x => x.id === id); if (!g) { bad.push(`Open question "${id}" is not in the data.`); return []; } return [{ id, topic: g.topic }]; });
  kb.open_gaps = kb.open_gaps.filter(g => !cs.answered.includes(g.id));

  if (bad.length) throw new ChangesetError(uniq(bad));

  // keep each source's back-references in step, for the ones this change used
  const used = new Set([...touched.sources, ...ref.values(), ...(removed.length ? Object.keys(kb.sources) : [])]);
  for (const id of used) {
    const s = kb.sources[id];
    s.referenced_entity_ids = kb.entities.filter(e => e.sources.includes(id) || e.metrics.some(x => x.sources.includes(id)) || e.dates.some(x => x.sources.includes(id))).map(e => e.id);
    s.referenced_relationship_ids = kb.relationships.filter(r => r.sources.includes(id)).map(r => r.id);
    if (!s.topic_scope) {
      const about = uniq([...s.referenced_entity_ids, ...kb.relationships.filter(r => r.sources.includes(id)).flatMap(r => [r.from_id, r.to_id])]).slice(0, 4).map(x => byId.get(x)!.name);
      s.topic_scope = `Covers ${about.join(', ')}`;
    }
  }
  const orphan = [...touched.sources].filter(id => { const s = kb.sources[id]; return !s.referenced_entity_ids.length && !s.referenced_relationship_ids.length; });
  orphan.forEach(id => { delete kb.sources[id]; touched.sources.delete(id); notes.push(`${id} was dropped because nothing cites it.`); });

  // the word list the research reads grows with the data
  const v = kb.meta.domain_vocab;
  v.roles = uniq([...v.roles, ...cs.entities.flatMap(e => e.roles)]).sort();
  v.relationship_types = uniq([...v.relationship_types, ...cs.links.map(l => l.type)]).sort();

  kb.meta.counts = { entities: kb.entities.length, relationships: kb.relationships.length, sources: Object.keys(kb.sources).length, unverified_claims: kb.unverified_claims.length, open_gaps: kb.open_gaps.length };
  const day = now.slice(0, 10);
  if (day > kb.meta.as_of) kb.meta.as_of = day;

  const entry: LogEntry = {
    id: `chg_${now.replace(/\D/g, '').slice(0, 14)}`, at: now, origin, title: cs.title, note: cs.note,
    touched: { entities: [...touched.entities], links: [...touched.links], sources: [...touched.sources] },
    evidence: cs.sources.filter(s => kb.sources[ref.get(s.ref)!]).map(s => ({ source: ref.get(s.ref)!, quote: s.quote.trim(), check: s.check ?? null })), fields, answered, removed,
  };
  return { kb, entry, notes };
}

export const changeCount = (c: Changeset) => c.entities.length + c.fields.length + c.links.length + c.link_edits.length + c.removals.length + c.metrics.length + c.dates.length + c.questions.length + c.answered.length;
