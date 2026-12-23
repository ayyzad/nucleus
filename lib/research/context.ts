/** The part of the data one page is about. The whole of it would cost far more to read than the page does. */
import type { Industry } from '@/industries/types';
import type { KnowledgeBase } from '@/lib/types';
import { entityLines, linkLine, questionLine, vocabulary } from '@/lib/updates/digest';

const flat = (s: string) => ` ${s.normalize('NFKD').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()} `;
/** Every way a name is written: in full, without its brackets, what the brackets say, and the short name on cards. */
function spellings(name: string, short?: string): string[] {
  const inside = [...name.matchAll(/\(([^)]*)\)/g)].flatMap(m => m[1].split(',')), bare = name.replace(/\s*\([^)]*\)/g, '');
  return [...new Set([name, bare, bare.replace(/,? (inc|llc|ltd|corp|corporation|plc|lp)\.?$/i, ''), ...inside, short ?? ''].map(s => s.trim()).filter(s => s.length >= 3))];
}
/** Who a text names, most often named first. Names of three or four letters have to match in capitals, so "GAIN" is not "gain". */
export function mentions(ind: Pick<Industry, 'kb' | 'picks'>, text: string): string[] {
  const low = flat(text), exact = ` ${text.replace(/[^\p{L}\p{N}]+/gu, ' ')} `, out: [string, number][] = [];
  for (const e of ind.kb.entities) {
    if (e.entity_type === 'stage' || e.entity_type === 'country') continue;
    const n = Math.max(0, ...spellings(e.name, ind.picks.shortNames?.[e.id]).map(s => (s.length <= 4 ? exact.split(` ${s.replace(/[^\p{L}\p{N}]+/gu, ' ')} `) : low.split(flat(s))).length - 1));
    if (n) out.push([e.id, n]);
  }
  return out.sort((a, b) => b[1] - a[1]).map(x => x[0]);
}

/** The companies, plants and bodies a headline is about. "Plant (Owner)" is not named when only its owner is, and people are left to their companies. */
export function subjects(ind: Pick<Industry, 'kb' | 'picks'>, text: string): string[] {
  const all = mentions(ind, text), by = new Map(ind.kb.entities.map(e => [e.id, e])), low = flat(text), bare = (name: string) => flat(name.replace(/\s*\([^)]*\)/g, ''));
  return all.filter(id => { const e = by.get(id)!, owner = e.name.match(/\(([^)]*)\)/)?.[1]; return e.entity_type !== 'person' && !(owner && !low.includes(bare(e.name)) && all.some(x => x !== id && bare(by.get(x)!.name) === flat(owner))); });
}

/** The same for every page of a run, so Claude reads it once and reuses it: the vocabulary, and every id with its name. */
export const reference = (kb: KnowledgeBase) => [...vocabulary(kb), '', 'EVERYTHING ON FILE, as id "name" type', ...kb.entities.map(e => `${e.id} "${e.name}" ${e.entity_type}`)].join('\n');

/** What is on file about the names in a text, up to `most` characters. The rounds of a named company count as named. */
export function onFile(ind: Pick<Industry, 'kb' | 'picks'>, text: string, most = 50_000): string {
  const { kb } = ind, name = new Map(kb.entities.map(e => [e.id, e.name])), by = new Map(kb.entities.map(e => [e.id, e])), named = mentions(ind, text).slice(0, 25), out: string[] = [], done = new Set<string>();
  let n = 0;
  const add = (lines: string[]) => { const size = lines.reduce((s, l) => s + l.length + 1, 0); if (n + size > most) return false; n += size; out.push(...lines); return true; };
  // everyone first, in short, and then the links, so a well-connected company cannot crowd out the others
  for (const id of named) for (const x of [id, ...kb.relationships.filter(r => r.from_id === id && r.type === 'RAISED_FINANCING').map(r => r.to_id)]) if (!done.has(x)) { done.add(x); add(entityLines(by.get(x)!)); }
  const links = new Set<string>();
  for (const id of named) for (const r of kb.relationships) if (!links.has(r.id) && (r.from_id === id || r.to_id === id) && add([linkLine(r, name)])) links.add(r.id);
  // a project or round that ties two of them together counts as named too
  const ties = new Map<string, Set<string>>();
  for (const id of named) for (const r of kb.relationships) { const x = r.from_id === id ? r.to_id : r.to_id === id ? r.from_id : null; if (x && !done.has(x) && /^(project|facility|financing_round)$/.test(by.get(x)!.entity_type)) ties.set(x, (ties.get(x) ?? new Set()).add(id)); }
  for (const [x, ends] of ties) if (ends.size > 1) add(entityLines(by.get(x)!));
  for (const g of kb.open_gaps) if (g.subject_ids.some(s => named.includes(s))) add([questionLine(g)]);
  return out.join('\n') || 'Nothing on file names anyone in this page.';
}
