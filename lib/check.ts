/** Rules JSON Schema cannot express: ids resolve, counts match, dates make sense, config points at real things. */
import type { Industry } from '@/industries/types';
import type { KnowledgeBase } from './types';

export function integrity(kb: KnowledgeBase): string[] {
  const out: string[] = [];
  const ids = new Set<string>(), all = [...kb.entities.map(e => e.id), ...kb.relationships.map(r => r.id)];
  all.forEach(id => { if (ids.has(id)) out.push(`Duplicate id "${id}"`); ids.add(id); });
  const ent = new Set(kb.entities.map(e => e.id));
  const src = (at: string, list: string[]) => list.forEach(s => { if (!kb.sources[s]) out.push(`${at} cites missing source "${s}"`); });
  Object.entries(kb.sources).forEach(([k, s]) => { if (s.id !== k) out.push(`Source key "${k}" holds id "${s.id}"`); if (s.url && !/^https?:\/\//.test(s.url)) out.push(`Source "${k}" has a url that is not a web address`); });
  kb.entities.forEach(e => {
    src(e.id, e.sources);
    e.metrics.forEach(m => src(`${e.id}/${m.id}`, m.sources));
    e.dates.forEach(d => { src(`${e.id}/${d.id}`, d.sources); if (d.end_date < d.start_date) out.push(`${e.id}/${d.id} ends before it starts`); });
    if (e.financing_details && !ent.has(e.financing_details.issuer_entity_id)) out.push(`${e.id} names missing issuer "${e.financing_details.issuer_entity_id}"`);
  });
  kb.relationships.forEach(r => {
    if (!ent.has(r.from_id)) out.push(`${r.id} starts at missing entity "${r.from_id}"`);
    if (!ent.has(r.to_id)) out.push(`${r.id} ends at missing entity "${r.to_id}"`);
    src(r.id, r.sources);
  });
  [...kb.open_gaps, ...kb.unverified_claims].forEach(g => g.subject_ids.forEach(s => { if (!ent.has(s)) out.push(`${g.id} is about missing entity "${s}"`); }));
  const n: Record<string, number> = { entities: kb.entities.length, relationships: kb.relationships.length, sources: Object.keys(kb.sources).length, unverified_claims: kb.unverified_claims.length, open_gaps: kb.open_gaps.length };
  Object.entries(kb.meta.counts).forEach(([k, v]) => { if (n[k] !== v) out.push(`meta.counts.${k} says ${v}, the file has ${n[k]}`); });
  return out;
}

export function configCheck(ind: Industry): string[] {
  const out: string[] = [];
  const ent = new Map(ind.kb.entities.map(e => [e.id, e]));
  const need = (where: string, id: string) => { if (!ent.has(id)) out.push(`${where} names missing entity "${id}"`); };
  const types = new Set(ind.edgeCategories.flatMap(c => c.types));
  [...new Set(ind.kb.relationships.map(r => r.type))].forEach(t => {
    if (!types.has(t)) out.push(`Relationship type ${t} has no colour group in edgeCategories`);
    if (!ind.lens[t]) out.push(`Relationship type ${t} has no reading in lens`);
  });
  const picks = ind.picks, scopes = new Set(ind.scopes.map(s => s.id)), charts = new Set(ind.focus?.capacity.map(c => c.id));
  Object.keys(picks.laneOverrides ?? {}).forEach(id => need('picks.laneOverrides', id));
  Object.keys(picks.shortNames ?? {}).forEach(id => need('picks.shortNames', id));
  Object.entries(picks.scopes ?? {}).forEach(([s, ids]) => { if (!scopes.has(s)) out.push(`picks.scopes names missing scope "${s}"`); ids.forEach(id => need(`picks.scopes.${s}`, id)); });
  Object.keys(picks.focus?.capacity ?? {}).forEach(c => { if (!charts.has(c)) out.push(`picks.focus.capacity names missing chart "${c}"`); });
  const topics = new Set(ind.topics(ind.kb).map(t => t.id));
  Object.entries(picks.topics ?? {}).forEach(([t, x]) => { if (!topics.has(t)) out.push(`picks.topics names missing topic "${t}"`); x.ids?.forEach(id => need(`picks.topics.${t}`, id)); });
  Object.values(ind.laneTopic ?? {}).forEach(t => { if (!topics.has(t)) out.push(`laneTopic names missing topic "${t}"`); });
  Object.entries(picks.profiles ?? {}).forEach(([id, p]) => { need('picks.profiles', id); p.jobs.forEach(j => { if (j.id) need(`picks.profiles.${id}`, j.id); }); });
  picks.news?.forEach(x => x.about.forEach(id => need(`picks.news "${x.title}"`, id)));
  const cov = picks.coverage;
  Object.keys(cov?.checked ?? {}).forEach(id => need('picks.coverage.checked', id));
  Object.entries(cov?.verdicts ?? {}).forEach(([name, v]) => { if (v.entity) need(`picks.coverage.verdicts "${name}"`, v.entity); else if (v.is !== 'out') out.push(`picks.coverage.verdicts "${name}" does not say which entry it is`); });
  const c = picks.checks, roles = new Set(ind.kb.entities.flatMap(e => e.roles));
  Object.entries(c?.registrants ?? {}).forEach(([id, cik]) => { need('checks.registrants', id); if (!/^\d{1,10}$/.test(cik)) out.push(`checks.registrants: "${cik}" is not an SEC number`); });
  [...(c?.notices?.phrases ?? []), ...(c?.awards ?? []), ...(c?.offerings ?? [])].forEach(x => x.entity && need('checks', x.entity));
  (c?.quietRoles ?? []).forEach(r => { if (!roles.has(r)) out.push(`checks.quietRoles names unused role "${r}"`); });
  const f = ind.focus;
  if (f) {
    if (!f.core(ind.kb).length) out.push('focus.core matches nothing');
    [...f.enablers, ...f.pairing.extraUsers].forEach(id => need('focus', id));
    f.capacity.forEach(c => c.rows.forEach(r => {
      need(`focus.capacity.${c.id}`, r.entity);
      if (!ent.get(r.entity)?.metrics.some(m => m.metric_key === r.metric && m.unit === c.unit && (!r.status || m.status_kind === r.status))) out.push(`focus.capacity.${c.id}: ${r.entity} has no "${r.metric}" in ${c.unit}`);
    }));
  }
  return out;
}
