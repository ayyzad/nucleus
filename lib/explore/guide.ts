/** What the page about how it all works shows: examples picked from the research itself, and how many links there are of each sort today. */
import { wordsOf } from './ties';
import type { Idea, Need } from '@/lib/desk/types';
import { hostOf } from '@/lib/desk/model';
import { inTheme, linkCount, themesOf, type Explore, type Item } from './model';

/** One real way from a piece of news to an idea. */
export interface Story { news: Item; topic: Item; need: Need; lead: Item; company: Item; idea: Item; it: Idea; cause?: Item; theme?: Item }
/** Letters that fit in a badge, so that an example shows whole where there is one. */
const FITS = 36;
/** Every lead that became an idea about a stock, those with the most causes behind them first. */
export function stories(x: Explore): Story[] {
  const out: Story[] = [];
  for (const it of x.m.idea.values()) {
    const l = x.d.ideas.leads.find(o => o.id === it.lead), need = l?.need && x.m.need.get(l.need), idea = x.item.get(`idea:${it.id}`), company = it.company && x.item.get(`company:${it.company}`), topic = l?.need && x.item.get(`topic:${l.need}`), lead = l && x.item.get(`lead:${l.id}`);
    if (!need || !idea || !company || !topic || !lead || out.some(o => o.topic === topic)) continue;
    const told = need.events.filter(e => (need.way === 'eased') === (e.way === 'eases')).map(e => x.m.fact.get(e.fact)!).filter(f => f?.title && f.cause).sort((a, b) => +(a.title!.length > FITS) - +(b.title!.length > FITS) || b.on.localeCompare(a.on))[0];
    if (told) out.push({ news: x.item.get(`fact:${told.id}`)!, topic, need, lead, company, idea, it, cause: [...x.item.values()].find(i => i.kind === 'cause' && i.name === told.cause), theme: x.item.get(`theme:${themesOf(x, topic)[0]?.id}`) });
  }
  return out.sort((a, b) => b.need.causes.length + b.need.fields.length - a.need.causes.length - a.need.fields.length);
}

/** The belief that people disagree about the most, with one voice from each side. */
export function debate(x: Explore) {
  const said = x.d.voices.quotes.flatMap(q => q.sides.map(o => ({ q, ...o })));
  const all = x.all.belief.map(i => { const on = said.filter(o => o.belief === i.id), who = (side: string) => [...new Set(on.filter(o => o.side === side).map(o => o.q.who))]; return { i, on, agree: who('agree'), disagree: who('disagree') }; }).filter(b => b.agree.length && b.disagree.length).sort((a, b) => b.agree.length + b.disagree.length - a.agree.length - a.disagree.length)[0];
  if (!all) return null;
  const voice = (side: string) => all.on.filter(o => o.side === side).map(o => ({ quote: x.item.get(`quote:${o.q.id}`)!, who: x.item.get(`person:${o.q.who}`)! })).filter(v => v.who).sort((a, b) => linkCount(x, b.who.key) - linkCount(x, a.who.key))[0];
  return { ...all, yes: voice('agree'), no: voice('disagree') };
}

/** Four names in a circle of links that no single source tells about. The one from the most sources is shown. */
export interface Loop { at: [Item, Item, Item, Item]; /** How the first is linked to the second, the second to the third, and so on. */ say: [string, string, string, string]; from: { host: string; url: string }[] }
export function loop(x: Explore): Loop | null {
  type End = { to: string; say: string; type: string; url: string };
  const near = new Map<string, End[]>(), key = (id: string) => ['company', 'gov', 'place', 'person'].map(k => `${k}:${id}`).find(k => x.item.has(k));
  for (const t of x.d.world.ties) {
    const a = key(t.from), b = key(t.to), url = t.src?.[0]?.url, v = x.d.world.verbs[t.type];
    if (!a || !b || a === b || !url || t.state !== 'confirmed' || t.end) continue;
    const [say, back] = wordsOf(t, v);
    for (const [from, e] of [[a, { to: b, say, type: t.type, url }], [b, { to: a, say: back, type: t.type, url }]] as [string, End][]) near.set(from, [...(near.get(from) ?? []).filter(o => o.to !== e.to), e]);
  }
  let best: { ends: End[]; score: number } | null = null;
  for (const [a, as] of near) for (const ab of as) for (const bc of near.get(ab.to) ?? []) if (bc.to !== a) for (const cd of near.get(bc.to) ?? []) {
    if (cd.to === a || cd.to === ab.to) continue;
    const da = near.get(cd.to)?.find(e => e.to === a);
    if (!da) continue;
    const ends = [ab, bc, cd, da], sources = new Set(ends.map(e => hostOf(e.url))).size, score = sources * 1000 + new Set(ends.map(e => e.type)).size * 100 + Math.min(99, ends.reduce((n, e) => n + linkCount(x, e.to), 0) / 10);
    if (sources > 1 && score > (best?.score ?? 0)) best = { ends, score };
  }
  if (!best) return null;
  const [ab, bc, cd, da] = best.ends;
  return { at: [da, ab, bc, cd].map(e => x.item.get(e.to)!) as Loop['at'], say: best.ends.map(e => e.say) as Loop['say'], from: best.ends.map(e => ({ host: hostOf(e.url), url: e.url })) };
}

/** The smallest and the largest of them, as words. */
const span = (ns: number[]) => { const a = Math.min(...ns), b = Math.max(...ns); return !ns.length ? '0' : a === b ? `${a}` : b === a + 1 ? `${a} or ${b}` : `${a} to ${b}`; };
/** How many links of each sort there may be, and how many there are. */
export function rules(x: Explore) {
  const ideas = [...x.m.idea.values()], leads = x.d.ideas.leads, quotes = x.d.voices.quotes, facts = x.d.facts, news = facts.filter(f => f.kind === 'event');
  const most = (list: string[]) => { const n = new Map<string, number>(); list.forEach(k => n.set(k, (n.get(k) ?? 0) + 1)); return Math.max(0, ...n.values()); };
  const pressing = most(x.d.needs.flatMap(n => [...new Set(n.events.map(e => e.fact))])), stock = most(ideas.flatMap(i => [...new Set([...i.for, ...i.against])])), sided = quotes.filter(q => q.sides.length).length;
  return {
    bet: `${ideas.filter(i => i.company).length} of ${ideas.length} ideas have one`, based: `${span(ideas.map(i => i.beliefs.length + (i.lead ? 1 : 0)).filter(Boolean))} for each idea`, warns: `${span(ideas.map(i => i.breaks.length))} for each idea`,
    affects: `Up to ${pressing} for one piece of news`, caused: { n: news.filter(f => f.cause).length, of: news.length }, gathers: `${span(x.d.needs.map(n => n.events.length))} for each signal`,
    from: `One for each of the ${leads.filter(l => l.need).length} leads`, points: `${span(leads.map(l => l.companies.length))} for each lead`, mentions: `Up to ${Math.max(0, ...facts.map(f => f.about.length))} for one fact`, bull: `Up to ${stock} for one fact`,
    belongs: `${span(x.all.topic.map(t => x.themes.filter(o => inTheme(t, o.id)).length))} for each topic`, made: `One for each of the ${x.d.calls.length} forecasts`, said: `One for each of the ${quotes.length} quotes`, sides: sided === quotes.length ? 'Every quote has one' : `${sided} of ${quotes.length} quotes have one`, shared: `Up to ${most(quotes.flatMap(q => q.sides.map(o => o.belief)))} for one belief`,
  };
}
