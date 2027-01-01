/** The gate a research file must pass before it is kept: its format, then every id it mentions. */
import { deskSchema } from '@/lib/schemas';
import { ChangesetError } from '@/lib/updates/apply';
import { BRIEF_WORDS, EMPTY, PARTS, textOf, wordsIn, type Desk, type Near } from './types';

const twice = (what: string, ids: string[]) => { const seen = new Set<string>(); return ids.filter(id => seen.has(id) || !seen.add(id)).map(id => `${what}: ${id} is there twice`); };

/** Every id that leads nowhere. Works on the whole, so a part loaded alone is checked against what is already there. */
export function loose(d: Desk): string[] {
  const things = new Set(d.world.things.map(t => t.id)), facts = new Set(d.facts.map(f => f.id)), ideas = new Set(d.ideas.ideas.map(i => i.id)), leads = new Set(d.ideas.leads.map(l => l.id)), beliefs = new Set(d.compass.beliefs.map(b => b.id)), methods = new Set(d.methods.map(m => m.id)), videos = new Set(d.videos.map(v => v.id)), studies = new Set(d.studies.map(s => s.id));
  const bad: string[] = [];
  const need = (from: string, kind: string, have: Set<string>, ids: (string | undefined)[]) => ids.forEach(id => { if (id !== undefined && !have.has(id)) bad.push(`${from}: no ${kind} called ${id}`); });
  const both = new Set([...things, ...ideas]);
  for (const t of d.world.ties) { need(`tie ${t.from} ${t.type} ${t.to}`, 'thing', things, [t.from, t.to]); if (!d.world.verbs[t.type]) bad.push(`tie ${t.from} ${t.type} ${t.to}: no words for ${t.type}`); }
  for (const f of d.facts) { need(`fact ${f.id}`, 'thing or idea', both, f.about); need(`fact ${f.id}`, 'thing', things, [...(f.does ?? []).map(e => e.thing), ...(f.bullish ?? []), ...(f.bearish ?? [])]); }
  for (const i of d.ideas.ideas) { const at = `idea ${i.id}`; need(at, 'fact', facts, [...i.for, ...i.against, ...i.market, ...(i.supports ?? []), ...(i.contradicts ?? [])]); need(at, 'thing', things, [i.company, ...i.needs]); need(at, 'belief', beliefs, i.beliefs); need(at, 'lead', leads, [i.lead]); }
  for (const l of d.ideas.leads) { const at = `lead ${l.id}`; need(at, 'fact', facts, [...l.for, ...l.against, ...l.market]); need(at, 'thing', things, [l.need, ...l.companies]); }
  for (const n of d.needs) { need(`need ${n.thing}`, 'thing', things, [n.thing]); need(`need ${n.thing}`, 'fact', facts, n.events.map(e => e.fact)); }
  for (const o of d.market.outlooks) need('outlook', 'thing', things, [o.thing]);
  for (const v of d.market.views) { need(`view ${v.id}`, 'thing', things, v.about); need(`view ${v.id}`, 'fact', facts, v.facts); }
  for (const x of d.dates) need(`date ${x.on}`, 'thing or idea', both, x.about);
  for (const p of d.score?.picks ?? []) need(`pick ${p.name}`, 'idea', ideas, [p.idea]);
  for (const m of d.methods) need(`method ${m.id}`, 'video', videos, m.videos);
  for (const v of d.videos) need(`video ${v.id}`, 'method', methods, v.methods);
  for (const p of d.programs) need(`program ${p.id}`, 'study', studies, p.claims.map(c => c.study));
  for (const b of d.compass.beliefs) need(`belief ${b.id}`, 'thing', things, b.needs);
  for (const c of d.calls) { const at = `forecast ${c.id}`; need(at, 'thing', things, [c.who, ...c.about]); need(at, 'fact', facts, [...c.for, ...c.against, ...c.checks.map(x => x.fact)]); need(at, 'idea', ideas, c.would.map(w => w.idea)); need(at, 'belief', beliefs, c.would.map(w => w.belief)); }
  for (const q of d.compass.questions) need(`question ${q.id}`, 'thing', things, q.about);
  const themes = new Set(d.themes.map(t => t.id)), views = new Set([...beliefs, ...d.grades.map(g => g.id)]);
  const sided = new Set([...ideas, ...views, ...facts, ...d.calls.map(c => c.id)]);
  const near = (from: string, x: { themes?: Near }) => need(from, 'theme', themes, Object.keys(x.themes ?? {}));
  for (const t of d.themes) need(`theme ${t.id}`, 'broad theme', new Set(d.themes.filter(o => o.broad).map(o => o.id)), t.in ? [t.in] : []);
  const ours = new Set([...ideas, ...leads]);
  for (const t of d.themes) for (const l of t.leads_to ?? []) { const at = `theme ${t.id} leads to ${l.thing}`; need(at, 'thing', things, [l.thing, ...l.companies]); need(at, 'fact', facts, l.facts); need(at, 'idea or lead', ours, l.ideas); }
  for (const t of d.world.things) near(`thing ${t.id}`, t);
  for (const f of d.facts) near(`fact ${f.id}`, f);
  for (const i of [...d.ideas.ideas, ...d.ideas.leads, ...d.calls]) near(i.id, i);
  for (const x of d.dates) near(`date ${x.on}`, x);
  for (const g of d.grades) { const at = `grade ${g.id}`; near(at, g); need(at, 'thing', things, [g.first]); need(at, 'fact', facts, [...g.for, ...g.against, ...g.parts.flatMap(p => p.facts)]); need(at, 'belief', views, g.from); need(at, 'fact', facts, [g.settled_by]); need(at, 'idea, forecast, belief or fact', sided, (g.takes ?? []).map(t => t.on)); }
  for (const p of d.voices.people) need(`person ${p.id}`, 'thing', things, [p.id]);
  for (const q of d.voices.quotes) { const at = `quote ${q.id}`; near(at, q); need(at, 'thing', things, [q.who, ...q.about]); need(at, 'belief', views, q.sides.map(s => s.belief)); need(at, 'fact', facts, [q.changed?.fact, q.checked?.fact]); }
  const any = new Set([...both, ...leads, ...views, ...d.calls.map(c => c.id)]);
  const all = new Set([...any, ...facts]);
  for (const b of d.briefs) { const at = `brief ${b.on}`, notes = [...b.updates, ...b.fresh], n = wordsIn(b); need(at, 'item', any, notes.flatMap(x => x.on)); need(at, 'fact', facts, notes.flatMap(x => x.facts)); if (n > BRIEF_WORDS) bad.push(`${at}: ${n} words, and ${BRIEF_WORDS} is the most`); if (!notes.length) bad.push(`${at}: nothing in it`); if (!textOf(b).length) bad.push(`${at}: no text to read`);
    for (const p of textOf(b)) for (const l of p.links ?? []) { if (l.to) need(at, 'item or fact', all, [l.to]); if (!l.to === !l.url) bad.push(`${at}: the link "${l.words}" leads to one place, ours or another`); if (![p.say, p.reading ?? ''].some(t => t.includes(l.words))) bad.push(`${at}: no words "${l.words}" under ${p.head}`); } }
  return [...bad, ...twice('things', [...d.world.things.map(t => t.id), ...d.ideas.ideas.map(i => i.id)]), ...twice('facts', d.facts.map(f => f.id)), ...twice('leads', d.ideas.leads.map(l => l.id)), ...twice('needs', d.needs.map(n => n.thing)), ...twice('views', d.market.views.map(v => v.id)),
    ...twice('studies', d.studies.map(s => s.id)), ...twice('methods', d.methods.map(m => m.id)), ...twice('videos', d.videos.map(v => v.id)), ...twice('beliefs', d.compass.beliefs.map(b => b.id)), ...twice('forecasts', d.calls.map(c => c.id)), ...twice('programs', d.programs.map(p => p.id)), ...twice('questions', d.compass.questions.map(q => q.id)),
    ...twice('themes', d.themes.map(t => t.id)), ...twice('grades', d.grades.map(g => g.id)), ...twice('people', d.voices.people.map(p => p.id)), ...twice('quotes', d.voices.quotes.map(q => q.id)), ...twice('briefs', d.briefs.map(b => b.on))];
}

/** Reads a file someone hands in: any of the parts, checked for format only. */
export function parseDesk(raw: unknown): Partial<Desk> {
  const check = deskSchema();
  if (!check(raw)) throw new ChangesetError((check.errors ?? []).map(e => `file: ${e.instancePath || '/'} ${e.message}`));
  return Object.fromEntries(PARTS.filter(p => p in (raw as object)).map(p => [p, (raw as Desk)[p]]));
}
/** What it would be with these parts put in. Throws with every reason it does not fit together. */
export function merged(now: Desk | null, change: Partial<Desk>): Desk {
  const d = { ...(now ?? EMPTY), ...change }, bad = loose(d);
  if (!d.about.as_of) bad.push('file: the first load needs the part "about"');
  if (bad.length) throw new ChangesetError(bad);
  return d;
}
