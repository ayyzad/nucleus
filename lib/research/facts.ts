/** A change as a list of single facts, so each can be checked, saved or held on its own. */
import type { KnowledgeBase } from '@/lib/types';
import { money, relHuman, human, fmtDate } from '@/lib/format';
import type { Changeset, NewSource } from '@/lib/updates/types';

type Part = 'entities' | 'fields' | 'links' | 'link_edits' | 'removals' | 'metrics' | 'dates' | 'answered';
const PARTS: Part[] = ['entities', 'fields', 'links', 'link_edits', 'removals', 'metrics', 'dates', 'answered'];
export interface Fact {
  part: Part; at: number;
  /** The whole fact in one line, for the second reading and for notes. */
  text: string;
  sources: NewSource[];
  /** Ids of entries this same change adds, which the fact cannot do without. */
  needs: string[];
  figures: { value: number; kind: 'usd' | 'percent' | 'number' }[];
}

const props = (o: object, skip: string[] = []) => Object.entries(o).filter(([k, v]) => v !== null && v !== undefined && !skip.includes(k)).map(([k, v]) => `${k}=${typeof v === 'object' ? JSON.stringify(v) : v}`).join(', ');

export function factsOf(kb: KnowledgeBase, cs: Changeset): Fact[] {
  const fresh = new Map(cs.entities.map(e => [e.id, e.name])), old = new Map(kb.entities.map(e => [e.id, e.name])), rel = new Map(kb.relationships.map(r => [r.id, r]));
  const n = (id: string) => fresh.get(id) ?? old.get(id) ?? id, link = (id: string) => { const r = rel.get(id); return r ? `${n(r.from_id)} ${relHuman(r.type)} ${n(r.to_id)}` : id; };
  const by = new Map(cs.sources.map(s => [s.ref, s])), src = (refs: string[]) => refs.flatMap(r => by.get(r) ?? []), added = (...ids: string[]) => ids.filter(id => fresh.has(id));
  const num = (kind: Fact['figures'][number]['kind'], ...vs: (number | null | undefined)[]) => vs.filter(v => v !== null && v !== undefined).map(value => ({ value: value!, kind }));
  const edge = (p: Changeset['links'][number]['properties'] = {}) => [...num('usd', p.amount_usd), ...num('percent', p.ownership_pct), ...num('number', p.min_volume, p.max_volume, p.unit_count, p.term_years)];
  // a target that takes the place of one on file is only right if both are about the same event
  const moves = (d: Changeset['dates'][number]) => { const x = d.is_target ? kb.entities.find(e => e.id === d.entity)?.dates.find(x => x.is_target && x.event_key === d.event_key && x.start_date !== d.start_date) : null; return x ? `. This replaces the target on file for the same event (${d.event_key}): ${fmtDate(x.start_date, x.date_precision)}, ${x.label}` : ''; };
  return [
    ...cs.entities.map((e, at): Fact => ({ part: 'entities', at, sources: src(e.sources), needs: added(...(e.financing_details ? [e.financing_details.issuer_entity_id] : [])),
      text: `New entry: ${e.name}, ${human(e.entity_type).toLowerCase()}. ${props({ roles: e.roles.join('/'), description: e.description, listing: e.listing ? props(e.listing) : null, status: e.status ? props(e.status) : null, location: e.location ? props(e.location) : null, financing: e.financing_details ? props({ ...e.financing_details, issuer_entity_id: n(e.financing_details.issuer_entity_id) }) : null })}`,
      figures: num('usd', e.financing_details?.amount_usd, e.financing_details?.post_money_valuation_usd) })),
    ...cs.fields.map((f, at): Fact => ({ part: 'fields', at, sources: src(f.sources), needs: added(f.entity), text: `Correction: ${n(f.entity)}, ${f.field} becomes ${JSON.stringify(f.to)}`, figures: typeof f.to === 'number' ? num('usd', f.to) : [] })),
    ...cs.links.map((l, at): Fact => ({ part: 'links', at, sources: src(l.sources), needs: added(l.from, l.to), figures: edge(l.properties), text: `Link: ${n(l.from)} ${relHuman(l.type)} ${n(l.to)} (${l.type}, ${l.modality ?? 'confirmed'}${l.properties && props(l.properties) ? `, ${props(l.properties)}` : ''})` })),
    ...cs.link_edits.map((l, at): Fact => ({ part: 'link_edits', at, sources: src(l.sources), needs: [], figures: edge(l.properties), text: `Change to the link "${link(l.link)}": ${props(l, ['link', 'sources'])}` })),
    ...cs.removals.map((r, at): Fact => ({ part: 'removals', at, sources: src(r.sources), needs: [], figures: [], text: `Remove the link "${link(r.link)}", because ${r.why}` })),
    ...cs.metrics.map((m, at): Fact => ({ part: 'metrics', at, sources: src(m.sources), needs: added(m.entity), figures: num(/^(usd|\$)/i.test(m.unit) ? 'usd' : /%|percent/i.test(m.unit) ? 'percent' : 'number', m.value, m.min_value, m.max_value), text: `Figure: ${n(m.entity)}, ${human(m.metric_key).toLowerCase()} ${props(m, ['entity', 'sources', 'metric_key'])}` })),
    ...cs.dates.map((d, at): Fact => ({ part: 'dates', at, sources: src(d.sources), needs: added(d.entity), figures: [], text: `${d.is_target ? 'Target date' : 'Event'}: ${n(d.entity)}, ${fmtDate(d.start_date, d.date_precision)}${d.end_date !== d.start_date ? ` (${d.start_date} to ${d.end_date})` : ''}, ${d.label}${moves(d)}` })),
    ...cs.answered.map((id, at): Fact => ({ part: 'answered', at, sources: [], needs: [], figures: [], text: `Settles the open question ${id}: ${kb.open_gaps.find(g => g.id === id)?.research_question ?? id}` })),
  ];
}
/** The same change with only these facts, and only the sources they use. */
export function only(cs: Changeset, facts: Fact[]): Changeset {
  const out = { ...cs } as Changeset, used = new Set(facts.flatMap(f => f.sources.map(s => s.ref)));
  for (const p of PARTS) { const keep = new Set(facts.filter(f => f.part === p).map(f => f.at)); (out as unknown as Record<string, unknown[]>)[p] = (cs[p] as unknown[]).filter((_, i) => keep.has(i)); }
  return { ...out, questions: [], sources: cs.sources.filter(s => used.has(s.ref)) };
}

const WORDS = Object.fromEntries('zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty'.split(' ').map((w, i) => [w, i])) as Record<string, number>;
const SCALE: [RegExp, number][] = [[/^(thousand|k)$/, 1e3], [/^(million|mm|m|mln)$/, 1e6], [/^(billion|bn|b)$/, 1e9], [/^(trillion|tn)$/, 1e12]];
const FOREIGN = /(€|£|¥|₩|₹|\b(?:C|A|CA|AU|CDN|HK|S|NZ)\$|\b(?:EUR|GBP|CAD|AUD|JPY|KRW|CNY|RMB|SEK|CHF)\b)\s*$/i, FOREIGN_AFTER = /^\s*(?:euros?|pounds?|yen|won|yuan|kronor|francs|(?:canadian|australian) dollars|EUR|GBP|CAD|AUD|JPY|KRW|CNY|RMB|SEK|CHF)\b/i;
/** Whether a text states a figure, as digits or in words: "$215.6 million", "215,600,000", "twelve", "1.9 GW" for 1900 MW. */
export function statesFigure(text: string, { value, kind }: Fact['figures'][number]): boolean {
  const same = (x: number) => Math.abs(x - value) <= Math.abs(value) * 1e-6;
  for (const m of text.matchAll(/(\d[\d,]*(?:\.\d+)?|\b(?:zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty)\b)[\s-]*([a-z%]+)?/gi)) {
    const x = WORDS[m[1].toLowerCase()] ?? Number(m[1].replace(/,/g, '')), next = (m[2] ?? '').toLowerCase(), scale = SCALE.find(([re]) => re.test(next))?.[1] ?? 1;
    if (kind === 'usd') {
      const after = text.slice(m.index + (scale > 1 ? m[0].length : m[1].length));
      if (same(x * scale) && !FOREIGN.test(text.slice(Math.max(0, m.index - 5), m.index)) && !FOREIGN_AFTER.test(after)) return true;
    } else if (same(x) || same(x * scale) || (/^(gw|gigawatt|tonne|tonnes|mt|mtu|metric)/.test(next) && same(x * 1000))) return true;
  }
  return false;
}
/** The figures a fact holds that its own quotes do not. */
export const unproven = (f: Fact) => { const said = f.sources.map(s => s.quote).join(' … '); return f.figures.filter(x => !statesFigure(said, x)); };
export const showFigure = (x: Fact['figures'][number]) => (x.kind === 'usd' ? money(x.value) : `${x.value.toLocaleString('en-US')}${x.kind === 'percent' ? '%' : ''}`);
