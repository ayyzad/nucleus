/**
 * What may go into the data. Fixed rules, no AI: the second reading's verdicts come in, and each fact is saved or left
 * out with the reason. Big news waits until a second source or a first-hand one says the same. Nothing waits for a
 * person, unless RESEARCH_SAVE is set to review: then everything does.
 */
import type { KnowledgeBase } from '@/lib/types';
import { fmtDate } from '@/lib/format';
import { equalName, sameName } from '@/lib/updates/checks';
import type { Changeset, HeldChange, LogEntry, NewEntity } from '@/lib/updates/types';
import type { Verdict } from './claude';
import { matching, needsBacking, reread, type Backing } from './confirm';
import { factsOf, only, showFigure, unproven, type Fact } from './facts';
import { topJobs } from './posts';
import { host, knownSite, relied, vetted } from './sites';

export interface Sorted { save: Changeset | null; hold: { change: Changeset; facts: string[]; why: string[]; confirm?: HeldChange['confirm'] }[]; /** Changes that waited for a second source and now have it. `again` when their page has more to give. */ backed: { id: string; again: boolean }[]; out: { text: string; why: string }[]; saved: string[] }

/** Two entries can only be one and the same if they are the same sort of thing. A plant often carries its owner's name. */
const sortOf = (t: string) => (/^(company|investor|agency|institution)$/.test(t) ? 'organization' : /^(facility|project|asset)$/.test(t) ? 'site' : t);
const near = (a: number, b: number) => Math.abs(a - b) <= 0.1 * Math.max(a, b);

/** A doubt about a fact. `ok` means it is saved all the same when nobody is asked. */
interface Doubt { text: string; ok?: boolean }
/** Whoever holds the top job this link gives to someone else, unless the same change says they have left. */
const holderOf = (kb: KnowledgeBase, l: Changeset['links'][number], left: (link: string) => boolean) => {
  const at = kb.entities.find(e => e.id === l.to)?.name ?? l.to, p = l.properties ?? {}, jobs = l.type === 'WORKS_AT' && p.is_current !== false && p.role_title ? topJobs(p.role_title, at) : [];
  const shared = (t: string | null) => topJobs(t ?? '', at).find(j => jobs.includes(j));
  const r = jobs.length ? kb.relationships.find(r => r.type === 'WORKS_AT' && r.to_id === l.to && r.from_id !== l.from && r.properties.is_current !== false && !r.properties.end_date && shared(r.properties.role_title) && !left(r.id)) : null;
  return r ? { r, job: shared(r.properties.role_title)! } : null;
};
const ends = (e: Pick<Changeset['link_edits'][number], 'properties'>) => e.properties?.is_current === false || !!e.properties?.end_date;
const twinOf = (kb: KnowledgeBase, e: NewEntity, same: (a: string, b: string) => boolean) => (e.financing_details ? undefined : kb.entities.find(x => sortOf(x.entity_type) === sortOf(e.entity_type) && same(x.name, e.name)));
/** Whether a change to something on file only fills in what was blank. To end a link is never that: a blank end date means it still runs. */
function fills(kb: KnowledgeBase, cs: Changeset, f: Fact): boolean {
  const blank = (x: unknown) => x === null || x === undefined || x === '';
  if (f.part === 'fields') { const c = cs.fields[f.at]; return blank(c.field.split('.').reduce<unknown>((o, k) => (o as Record<string, unknown> | null | undefined)?.[k], kb.entities.find(e => e.id === c.entity))); }
  const c = cs.link_edits[f.at], r = kb.relationships.find(x => x.id === c.link);
  return !!r && !ends(c) && !c.modality && !c.confidence && Object.entries(c.properties ?? {}).every(([k, v]) => blank(v) || blank((r.properties as unknown as Record<string, unknown>)[k]));
}

/** Signs that the data already holds this under another name, or says something else. */
function clashes(kb: KnowledgeBase, cs: Changeset, f: Fact, left: (link: string) => boolean, trusted: boolean, page: { date: string | null; today: string }): string | Doubt | null {
  const name = (id: string) => kb.entities.find(e => e.id === id)?.name ?? id;
  if (f.part === 'entities') {
    const e: NewEntity = cs.entities[f.at], d = e.financing_details;
    if (d) {
      const old = kb.entities.find(x => x.financing_details?.issuer_entity_id === d.issuer_entity_id && (x.financing_details.round_stage === d.round_stage || (!!d.amount_usd && !!x.financing_details.amount_usd && near(d.amount_usd, x.financing_details.amount_usd))));
      return old ? `${name(d.issuer_entity_id)} already has a similar round on file: ${old.name}.` : null;
    }
    const twin = kb.entities.find(x => (sortOf(x.entity_type) === sortOf(e.entity_type) ? sameName(x.name, e.name) : x.entity_type !== 'person' && e.entity_type !== 'person' && x.name.toLowerCase() === e.name.toLowerCase()));
    // a longer name is often a subsidiary, and the second reading has seen both; the very same name is not
    return twin ? { text: `This may be ${twin.name}, which is already on file.`, ok: e.entity_type !== 'person' && !equalName(twin.name, e.name) } : null;
  }
  if (f.part === 'links') {
    const l = cs.links[f.at], p = l.properties ?? {}, same = kb.relationships.filter(r => r.from_id === l.from && r.type === l.type && r.to_id === l.to);
    if (same.some(r => r.modality !== (l.modality ?? 'confirmed'))) return `A link like this is on file as ${same.find(r => r.modality !== (l.modality ?? 'confirmed'))!.modality}.`;
    // the same link again fills in blanks on the one on file
    if (same.length && !trusted && ends(l)) return 'It would end a link on file.';
    if (same.some(r => p.amount_usd != null && r.properties.amount_usd != null && p.amount_usd !== r.properties.amount_usd)) return 'The same link is on file with another amount.';
    const boss = holderOf(kb, l, left);
    return boss ? `${name(boss.r.from_id)} is on file as the current ${boss.job}.` : null;
  }
  if (f.part === 'metrics') {
    const m = cs.metrics[f.at], old = kb.entities.find(e => e.id === m.entity)?.metrics.filter(x => x.metric_key === m.metric_key && x.status_kind === m.status_kind && x.unit === m.unit) ?? [];
    const other = old.find(x => (x.value ?? x.max_value) !== (m.value ?? m.max_value ?? null) && (x.as_of_date ?? null) === (m.as_of_date ?? null) && (x.target_end_date ?? null) === (m.target_end_date ?? null));
    return other ? `Another figure for the same thing is on file: ${other.value ?? `${other.min_value ?? ''} to ${other.max_value ?? ''}`} ${other.unit}.` : null;
  }
  if (f.part === 'dates') {
    const d = cs.dates[f.at], old = kb.entities.find(e => e.id === d.entity)?.dates.find(x => x.event_key === d.event_key && x.is_target === d.is_target && x.start_date !== d.start_date);
    if (!old) return null;
    // a target that a later page moves, or states more exactly, takes the place of the one on file
    // when the page was published comes from the page itself, never from the model that read it
    const now = page.date ?? '', then = old.sources.map(s => kb.sources[s]?.published_date ?? '').sort().at(-1) ?? '';
    const within = d.start_date >= old.start_date && d.end_date <= old.end_date;
    return { text: `Another date for the same thing is on file: ${fmtDate(old.start_date, old.date_precision)}.`, ok: trusted && d.is_target && d.event_type === old.event_type && (within || (!!now && !!then && now > then && now <= page.today)) };
  }
  return null;
}

/** Sorts the facts of one page. `verdicts` count in the order of `factsOf`. */
export function sort(kb: KnowledgeBase, given: Changeset, verdicts: Verdict[], o: { url: string; review?: boolean; /** The log of changes, which tells what the research brought by itself. */ changes?: LogEntry[]; /** The date the page itself carries. */ date?: string | null; today?: string; /** Makes big news wait for a second source. The research always gives it. */ backing?: Backing }): Sorted {
  const base = vetted(kb, o.changes ?? []), known = knownSite(base, o.url), trusted = relied(base, o.url), today = o.today ?? new Date().toISOString().slice(0, 10);
  // a site not used before adds facts, but not with the highest confidence
  const cs: Changeset = known ? structuredClone(given) : { ...given, links: given.links.map(l => (l.confidence === 'high' ? { ...l, confidence: 'medium' as const } : l)) };
  const facts = factsOf(kb, cs), by = new Map(verdicts.map(v => [v.n, v])), out: Sorted['out'] = [], why = new Map<Fact, string[]>(), gone = new Set<Fact>();
  const drop = (f: Fact, w: string) => { if (!gone.has(f)) { gone.add(f); out.push({ text: f.text, why: w }); } };
  const adds = new Map(facts.filter(f => f.part === 'entities').map(f => [cs.entities[f.at].id, f])), uses = (id: string) => facts.filter(f => f.needs.includes(id));
  /** Whether a link ties a new entry in: any will do, except that a round has to hang on the company that raised it. */
  const ties = (f: Fact, id: string) => f.part === 'links' && f.needs.includes(id) && (cs.entities.find(e => e.id === id)!.entity_type !== 'financing_round' || cs.links[f.at].type === 'RAISED_FINANCING');

  const ending = new Map(facts.filter(f => f.part === 'link_edits' && ends(cs.link_edits[f.at]) && by.get(facts.indexOf(f))?.verdict === 'stated' && f.sources.length && f.sources.every(s => s.check === 'found') && trusted).map(f => [cs.link_edits[f.at].link, f] as const)), leavers = { has: (id: string) => ending.has(id) };
  // a new holder of a top job stands or falls with the news that the last one left
  const after = new Map(facts.flatMap(f => { const b = f.part === 'links' ? holderOf(kb, cs.links[f.at], () => false) : null, end = b && ending.get(b.r.id); return end ? [[f, end] as const] : []; }));
  const backing = o.review ? undefined : o.backing, waits = new Map<Fact, string>();
  for (const f of facts) {
    const v = by.get(facts.indexOf(f)), doubts: Doubt[] = [], doubt = (text: string, ok = false) => doubts.push({ text, ok });
    if (f.sources.some(s => s.check !== 'found') || (!f.sources.length && f.part !== 'answered')) { drop(f, 'The quoted words are not on the page.'); continue; }
    if (v?.verdict === 'not_stated') { drop(f, v.why); continue; }
    // an entry that is on file under another name still matters when something new hangs on it
    if (v?.verdict === 'on_file') { if (f.part === 'entities' && uses(cs.entities[f.at].id).length) doubt(`It may be on file already. ${v.why}`); else { drop(f, `Already on file. ${v.why}`); continue; } }
    if (!v) doubt('The second reading gave no answer on this one.');
    if (f.part === 'removals') doubt('It would remove something on file.');
    if (f.part === 'fields' || f.part === 'link_edits') { const ok = trusted || fills(kb, cs, f); doubt(ok || o.review ? 'It changes something already on file.' : `It changes something already on file, and ${host(o.url) || 'this site'} is not yet used enough for that.`, ok); }
    if (f.part === 'answered') doubt('It would close an open question.', known);
    const bare = unproven(f), clash = clashes(kb, cs, f, id => leavers.has(id), trusted, { date: o.date ?? null, today });
    if (bare.length) doubt(`The quoted words do not give ${bare.map(showFigure).join(' or ')}.`);
    if (clash) doubts.push(typeof clash === 'string' ? { text: clash } : clash);
    if (f.part === 'links' && cs.links[f.at].confidence === 'low') doubt('The page itself is not sure of it.', true);
    const no = o.review ? [] : doubts.filter(d => !d.ok);
    if (no.length) { drop(f, no.map(d => d.text).join(' ')); continue; }
    const need = backing && needsBacking(kb, cs, f, o.url, known, backing, u => knownSite(base, u));
    if (need?.repeats) { drop(f, 'It is waiting for a second source already, and this page is not one: it passes on the same report.'); continue; }
    if (need) waits.set(f, need.topic);
    why.set(f, o.review ? doubts.map(d => d.text) : need ? [`Waiting for a second source, because it is about ${need.topic}.`] : []);
  }
  // nothing outlives the entry it hangs on, and an entry nothing hangs on is no use: a round needs its company, a company at least one link
  for (let again = true; again;) {
    again = false;
    for (const f of facts) if (!gone.has(f) && f.needs.some(id => gone.has(adds.get(id)!))) { drop(f, 'It hangs on something that was left out.'); again = true; }
    for (const [f, end] of after) if (!gone.has(f) && gone.has(end)) { drop(f, 'Whoever holds the post on file has not been shown to have left.'); again = true; }
    for (const [id, f] of adds) if (!gone.has(f) && !facts.some(x => !gone.has(x) && ties(x, id))) { drop(f, 'No link to it is left.'); again = true; }
  }
  // closing a question takes an answer: something else from this page has to stand
  for (const f of facts) if (f.part === 'answered' && !gone.has(f) && !o.review && !facts.some(x => x.part !== 'answered' && !gone.has(x))) drop(f, 'Nothing that answers it was left.');
  const left = facts.filter(f => !gone.has(f)), page = !o.review ? [] : [...(known ? [] : [`This is the first page used from ${host(o.url)}.`]), 'Everything waits for you: RESEARCH_SAVE is set to review.'];
  // whatever is held holds back what depends on it, and an entry whose links are all held waits with them
  const held = new Set(left.filter(f => page.length || why.get(f)!.length));
  for (let again = true; again;) {
    again = false;
    for (const f of left) if (!held.has(f)) {
      const id = f.part === 'entities' ? cs.entities[f.at].id : null;
      if (f.needs.some(x => held.has(adds.get(x)!)) || held.has(after.get(f)!) || (id && !left.some(x => !held.has(x) && ties(x, id)))) { held.add(f); again = true; }
    }
  }
  const save = left.filter(f => !held.has(f));
  // one decision per bundle: facts that share a new entry, or are held for the same reason, are decided together
  const bundles: Fact[][] = [], shares = (a: Fact, b: Fact) => { const ids = (f: Fact) => [...f.needs, ...(f.part === 'entities' ? [cs.entities[f.at].id] : [])].filter(id => held.has(adds.get(id)!)); return ids(a).some(x => ids(b).includes(x)) || after.get(a) === b || after.get(b) === a || (!!o.review && ( (page.length > 0 && why.get(a)!.length === 0 && why.get(b)!.length === 0) || (why.get(a)!.length > 0 && why.get(a)!.join() === why.get(b)!.join()))); };
  for (const f of held) { const mine = bundles.filter(b => b.some(x => shares(x, f))); const rest = bundles.filter(b => !mine.includes(b)); bundles.splice(0, bundles.length, ...rest, [...mine.flat(), f]); }
  const settled = backing ? backing.waiting.filter(h => save.some(f => matching(kb, cs, f, h).length)).map(h => ({ id: h.id, again: factsOf(kb, h.change).some(g => !save.some(f => matching(kb, cs, f, h).some(x => x.text === g.text))) })) : [];
  return {
    backed: settled,
    save: save.length ? only(cs, save) : null, saved: save.map(f => f.text), out,
    hold: bundles.map(b => b.sort((x, y) => facts.indexOf(x) - facts.indexOf(y))).map(b => ({ change: only(cs, b), facts: b.map(f => f.text), why: [...new Set([...page, ...b.flatMap(f => why.get(f)!)])], ...(backing ? { confirm: reread(kb, cs, b, waits, o.url, backing.text) } : {}) })),
  };
}

/** What is wrong with a proposal before anyone else looks at it, in words Claude can act on. */
export function faults(kb: KnowledgeBase, cs: Changeset, text: string, today: string): string[] {
  const flat = (s: string) => ` ${s.normalize('NFKD').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()} `, page = flat(text);
  return [
    ...cs.sources.filter(s => s.check !== 'found').map(s => `Source ${s.ref}: these words are not in the page text. Copy them exactly: "${s.quote.slice(0, 160)}"`),
    ...factsOf(kb, cs).flatMap(f => unproven(f).map(x => `${f.text.slice(0, 160)}: the quoted words do not give ${showFigure(x)}. Quote the passage that does, or leave the figure out.`)),
    ...cs.entities.filter(e => ['company', 'investor', 'person'].includes(e.entity_type) && !page.includes(flat(e.name.replace(/\s*\([^)]*\)/g, '')))).map(e => `New entry ${e.id}: the page never writes the name "${e.name}".`),
    ...cs.entities.flatMap(e => { const t = twinOf(kb, e, equalName); return t ? [`New entry ${e.id}: ${t.name} is on file as ${t.id}. Use that id.`] : []; }),
    ...cs.links.flatMap(l => { const b = holderOf(kb, l, id => cs.link_edits.some(x => x.link === id && ends(x))); return b ? [`${b.r.from_id} is on file as the current ${b.job} of ${l.to} (link ${b.r.id}). If the page says they were replaced, also change that link to is_current false. If this post is at a division or subsidiary, name it in role_title.`] : []; }),
    ...cs.entities.filter(e => !cs.links.some(l => l.from === e.id || l.to === e.id)).map(e => `New entry ${e.id} has no link to anything.`),
    ...cs.entities.filter(e => e.entity_type === 'financing_round' && !cs.links.some(l => l.type === 'RAISED_FINANCING' && l.to === e.id)).map(e => `New round ${e.id} needs a RAISED_FINANCING link from the company that raised it.`),
    ...cs.dates.filter(d => !d.is_target && d.start_date > today).map(d => `Date "${d.label}" lies ahead of ${today}, so is_target has to be true.`),
    ...cs.dates.filter(d => d.end_date < d.start_date).map(d => `Date "${d.label}" ends before it starts.`),
  ];
}
