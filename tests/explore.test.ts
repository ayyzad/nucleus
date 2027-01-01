/** The linked items behind the research pages: every link reads from both ends, every item has a page, and nothing says what we decided about an idea. */
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { deskModel } from '@/lib/desk/model';
import type { Desk } from '@/lib/desk/types';
import { menu, tabs } from '@/lib/explore/menu';
import { pointOf } from '@/components/explore/build';
import { loose } from '@/lib/desk/check';
import { explore, GROUPS, homeOf, inTheme, keyOf, LISTS, look, maker, said, siteSort } from '@/lib/explore/model';
import { go, scope, to } from '@/lib/explore/scope';
import { shelves } from '@/lib/explore/shelf';
import { contested, count, holders, stands } from '@/lib/explore/sides';
import { whole } from '@/lib/explore/whole';
import { deskSchema } from '@/lib/schemas';

const raw = (): Desk => JSON.parse(readFileSync('sample/desk/research.json', 'utf8')), x = explore(deskModel(raw(), true));

test('every link can be followed from both ends, with words for each way', () => {
  let n = 0;
  for (const [from, links] of x.links) for (const l of links) {
    n++; assert.ok(x.item.has(from) && x.item.has(l.to), `${from} to ${l.to}`); assert.ok(l.say && l.back && GROUPS[l.group], `${from} ${l.say} ${l.to}`);
    assert.ok(x.links.get(l.to)?.some(b => b.to === from && b.say === l.back && b.back === l.say), `${l.to} does not lead back to ${from}`);
  }
  assert.ok(n > 50);
});

test('every item has a name that fits a badge, an icon, and an address that a page answers', () => {
  for (const i of x.item.values()) {
    const [at, id] = i.path.split('?')[0].split('/');
    assert.ok(existsSync(id ? `app/research/${at}/[id]/page.tsx` : 'app/research/[list]/page.tsx') && (id || LISTS.some(l => l.path === at)), i.path);
    assert.ok(i.name && i.icon && i.word, i.key); assert.ok(i.name.length <= 80, `${i.name} is long for a badge`);
  }
});

test('no item says what we decided about an idea', () => {
  const words = JSON.stringify([...x.item.values()].map(i => [i.word, i.name])) + JSON.stringify([...x.links.values()].flat().map(l => [l.say, l.back, l.head])) + JSON.stringify(shelves(x.d));
  assert.doesNotMatch(words, /candidate|on watch|rejected|approv/i);
});

test('the menu counts what the lists hold, and a theme never holds more than all of them', () => {
  for (const l of menu(x)) { const all = x.all[l.kind as keyof typeof x.all].length; assert.equal(l.n[''], all); for (const [t, n] of Object.entries(l.n)) assert.ok(n <= all, `${l.label} in ${t}`); }
  assert.ok(tabs(x).filter(t => t.top).length <= 8, 'no more themes across the top than fit');
});

test('the whole map holds every link between two of its items once, and a theme only its own items', () => {
  const all = whole(scope(x, {})), ids = new Set(all.dots.map(d => d.id)); assert.ok(all.dots.length > 10 && all.lines.length > 10);
  assert.ok(all.lines.every(l => ids.has(l.a) && ids.has(l.b)), 'a line ends at an item'); assert.ok(all.dots.every(d => all.lines.some(l => l.a === d.id || l.b === d.id)), 'no item hangs loose');
  assert.equal(all.lines.length * 2, [...ids].reduce((n, id) => n + x.links.get(id)!.filter(l => ids.has(l.to)).length, 0));
  for (const t of x.themes) assert.ok(whole(scope(x, { theme: t.id })).dots.every(d => inTheme(x.item.get(d.id)!, t.id)), t.id);
});

test('an address keeps the theme and the way of looking, and drops what is not known', () => {
  assert.equal(to('ideas'), '/research/ideas'); assert.equal(to('ideas', 'ai'), '/research/ideas?theme=ai'); assert.equal(to('facts?cause=war', 'ai', 'map'), '/research/facts?cause=war&theme=ai&view=map'); assert.equal(to('themes/ai', 'nuclear'), '/research/themes/ai');
  const s = scope(x, { theme: 'nowhere', view: 'sideways' }); assert.equal(s.theme, undefined); assert.equal(s.view, 'explore');
  assert.ok(go(scope(x, { view: 'map' }), 'ideas/a').endsWith('view=map')); assert.ok(!go(scope(x, { view: 'page' }), 'ideas/a').includes('view'), 'a link on a page opens in Explore');
});

test('every item lights a theme it is in, and a cause the one most of its news is in', () => {
  const broadOf = (id?: string) => x.themes.find(t => t.id === id)?.in ?? id;
  for (const i of x.item.values()) { const t = homeOf(x, i); if (i.kind !== 'cause' && i.kind !== 'theme') assert.ok(t === undefined || inTheme(i, t), i.key); }
  for (const c of x.all.cause) { const t = homeOf(x, c), news = x.all.fact.filter(f => x.m.fact.get(f.id)!.cause === c.name); assert.ok(t ? news.some(f => x.themes.some(o => inTheme(f, o.id) && broadOf(o.id) === t)) : true, c.name); }
  assert.ok(x.all.cause.some(c => homeOf(x, c)), 'some cause has a theme');
});

test('a fact shows what it does to a topic without a signal, and that reads from both ends', () => {
  const d = raw(), f = d.facts.find(o => o.kind === 'event')!, t = d.world.things.find(o => o.type === 'topic' && !d.needs.some(n => n.thing === o.id)) ?? d.world.things.find(o => !d.needs.some(n => n.thing === o.id))!;
  f.does = [{ thing: t.id, way: 'eases', how: 'Supply up' }, { thing: t.id, way: 'presses', how: 'Risk up' }];
  const y = explore(deskModel(d, true)), of = (w: string) => y.effects.get(f.id)!.find(o => o.on.endsWith(`:${t.id}`) && o.word === w)!, e = of('Supply up');
  assert.equal(e.group, 'less'); assert.equal(e.tone, 'less'); assert.ok(y.links.get(e.on)!.some(l => l.to === `fact:${f.id}` && l.group === 'less'));
  assert.equal(of('Risk up').tone, 'more', 'a risk can be an opening or a problem');
});

test('good for a stock and good for a claim are two things', () => {
  const d = raw(), i = d.ideas.ideas.find(o => o.company)!, rival = d.world.things.find(o => o.type === 'company' && o.id !== i.company)!, f = d.facts.find(o => ![...i.for, ...i.against, ...i.market].includes(o.id))!;
  i.supports = [f.id]; i.against = [f.id]; f.bullish = [rival.id];
  const other = { ...i, id: 'without-a-stock', company: undefined, supports: undefined }; d.ideas.ideas.push(other);
  const y = explore(deskModel(d, true)), on = (k: string) => (y.effects.get(f.id) ?? []).filter(e => e.on === k).map(e => e.word), groups = (k: string) => y.links.get(k)!.filter(l => l.to === `fact:${f.id}`).map(l => l.group);
  assert.deepEqual(on(`company:${i.company}`), ['Bearish']); assert.deepEqual(on(`company:${rival.id}`), ['Bullish']); assert.deepEqual(on(`idea:${i.id}`), ['Supports']);
  assert.deepEqual(groups(`idea:${i.id}`).sort(), ['bear', 'supports']); assert.deepEqual(groups('idea:without-a-stock'), ['contradicts'], 'without a stock nothing is bullish or bearish');
});

test('a company goes by the name people say', () => {
  for (const [long, short] of [['Alpha Neuro, Inc.', 'Alpha Neuro'], ['The Beta Company', 'Beta'], ['Gamma & Co., Inc.', 'Gamma'], ['Delta Corporation Ltd.', 'Delta'], ['Epsilon N.V.', 'Epsilon'], ['Zeta Energy Group Ltd', 'Zeta Energy Group'], ['Incline', 'Incline'], ['Eta plc', 'Eta'], ['Company', 'Company']]) assert.equal(said(long), short);
});

test('the Library shows only what there is something on', () => {
  const d = raw(), all = shelves(d); assert.ok(all.length > 5); assert.ok(all.every(b => b.n > 0 && b.holds.length > 0));
  assert.ok(!shelves({ ...d, videos: [], reports: [] }).some(b => b.path === 'videos' || b.path === 'reports'));
});

test('a link that is planned or uncertain never reads as a fact', async () => {
  const { wordsOf, noteOf } = await import('../lib/explore/ties');
  const v = { say: 'invests in', back: 'has money from', cat: 'funding', out: 'holdings', in: 'backers', short: ['invests in', 'has money from'] } as unknown as Parameters<typeof wordsOf>[1];
  assert.deepEqual(wordsOf({ type: 'INVESTS_IN', state: 'confirmed', usd: 5e9 }, v), ['invests in', 'has money from']);
  assert.deepEqual(wordsOf({ type: 'INVESTS_IN', state: 'planned', usd: 5e9 }, v), ['plans to invest up to $5B in', 'may get up to $5B from']);
  assert.deepEqual(wordsOf({ type: 'INVESTS_IN', state: 'potential' }, v), ['may invest in', 'may get money from']);
  for (const state of ['planned', 'conditional', 'considering', 'potential'] as const) assert.notEqual(wordsOf({ type: 'SOMETHING_NEW', state }, v)[0], v.say);
  assert.equal(noteOf({ type: 'FUNDS', state: 'confirmed', usd: 9e8 }), '$900M');
  assert.equal(noteOf({ type: 'BUILDS_FOR', state: 'confirmed', usd: 9e8, note: 'Up to $900M' }), 'Up to $900M');
  assert.equal(noteOf({ type: 'OWNS_PLANNED', state: 'planned', usd: 6.3e9, note: '$49.75 a share in cash' }), '$6.3B. $49.75 a share in cash');
});

test('the boxes of a map share the height there is', async () => {
  const { fit, GAP, tall } = await import('../lib/explore/fit');
  const box = (n: number) => ({ id: `${n}`, tone: 'comp', mark: 'company', title: '', n, rows: Array.from({ length: n }, () => ({ icon: 'company', name: 'x', href: '#' })) }) as unknown as Parameters<typeof tall>[0];
  const four = [box(10), box(2), box(10), box(5)], high = (n: number[]) => n.reduce((s, r, k) => s + tall(four[k], r), 0) + GAP * 3;
  for (const room of [420, 640, 900]) assert.ok(high(fit(four, room)) <= room, `${room}`);
  assert.deepEqual(fit(four, 5000), [10, 2, 10, 5]);
  assert.ok(fit(four, 640).every(n => n > 0));
});

test('a broad theme holds what the themes inside it hold, and each item once', () => {
  const d = raw(), [a, b, c] = d.themes;
  const y = explore(deskModel({ ...d, themes: [{ ...a, in: 'wide' }, { ...b, in: 'wide' }, { ...c, broad: true }, ...d.themes.slice(3), { id: 'wide', name: 'Wide', order: 1, broad: true }] }, true));
  const has = (id: string) => y.all.company.filter(i => inTheme(i, id)).map(i => i.id);
  assert.deepEqual(new Set(has('wide')), new Set([...has(a.id), ...has(b.id)]));
  const row = tabs(y).find(t => t.id === 'wide')!;
  assert.deepEqual(row.in.map(t => t.id).sort(), [a.id, b.id].sort());
  assert.deepEqual(tabs(y).find(t => t.id === c.id)!.in, []);
  assert.equal(menu(y).find(i => i.kind === 'theme')!.n[''], 2);
  assert.equal(scope(y, { theme: 'wide' }).theme, 'wide'); assert.equal(scope(y, { theme: a.id }).theme, a.id);
});

test('a forecast can be made by a company or an office as well as by a person', () => {
  const d = raw(), c = d.calls[0], other = d.world.things.find(t => t.type === 'company')!;
  assert.equal(maker(x, c.who), `person:${c.who}`);
  c.who = other.id; delete c.n;
  const y = explore(deskModel(d, true));
  assert.ok(y.item.has(maker(y, other.id)) && y.links.get(maker(y, other.id))!.some(l => l.to === `forecast:${c.id}`));
});

test('a place says what sort it is, and a city stays off the map and out of the sites', () => {
  const d = raw(), put = (id: string, kind?: string) => d.world.things.push({ id, name: id, type: 'facility', kind });
  put('pit', 'Copper mine'); put('quay', 'Oil port'); put('reactor', 'Nuclear plant'); put('works', 'Chip plant'); put('town', 'City'); put('estate', 'Chip district'); put('pad', 'Launch site'); put('plain'); put('field', 'Mining area'); put('farms', 'Farm area');
  Object.assign(d.world.verbs, { BASED_IN: { say: 'is based in', back: 'is home to', cat: 'other', out: 'partners', in: 'partners' } });
  for (const to of ['town', 'pit']) d.world.ties.push({ from: 'frostmere', type: 'BASED_IN', to, state: 'confirmed', conf: 'high' });
  const y = explore(deskModel(d, true)), sort = (id: string) => siteSort(y, y.item.get(`place:${id}`)!), map = whole(scope(y, {})).dots.map(o => o.id);
  assert.deepEqual(['pit', 'quay', 'reactor', 'works', 'town', 'estate', 'pad', 'plain', 'field', 'farms'].map(sort), ['mines', 'ports', 'energy', 'factories', 'cities', 'cities', 'other', 'other', 'mines', 'other']);
  assert.equal(y.item.get('place:pit')!.word, 'Copper mine'); assert.equal(y.item.get('place:plain')!.word, 'Place');
  assert.ok(map.includes('place:pit') && !map.includes('place:town'));
  assert.equal(y.links.get('company:frostmere')!.find(l => l.to === 'place:town')!.group, 'where');
});

test('a place without a word on its point counts as approximate', () => {
  const d = raw(); d.world.things.push({ id: 'pit', name: 'Pit', type: 'facility', lat: 1, lon: 2 }, { id: 'quay', name: 'Quay', type: 'facility', lat: 1, lon: 2, spot: 'exact' }, { id: 'plain', name: 'Plain', type: 'facility' });
  const s = scope(explore(deskModel(d, true)), {}), of = (id: string) => pointOf(s, s.x.item.get(`place:${id}`)!);
  assert.deepEqual(['pit', 'quay', 'plain'].map(id => of(id)?.exact), [false, true, undefined]);
});

test('every item a brief names has a page, and says what the news does to it', async () => {
  const { effectOf, itemOf } = await import('../lib/explore/model'), notes = x.d.briefs.flatMap(b => [...b.updates, ...b.fresh]);
  assert.ok(notes.length > 2); for (const n of notes) for (const id of n.on) assert.ok(x.item.has(itemOf(x, id) ?? ''), id);
  assert.equal(itemOf(x, 'nobody'), undefined);
  // a fact speaks for the idea and for the stock behind it
  const i = x.d.ideas.ideas.find(o => o.company && o.for.length)!; for (const k of [`idea:${i.id}`, `company:${i.company}`]) assert.equal(effectOf(x, [i.for[0]], k)?.word, 'Bullish');
});

test('a belief shows both sides, each holder once, and every holder shows the belief', () => {
  const d = raw(), c = d.calls[0], b1 = d.grades.find(g => g.id === 'b1')!, slow = d.grades.find(g => g.id === 'slow-boats')!, firm = d.world.things.find(t => t.type === 'company')!;
  c.who = firm.id; delete c.n;
  b1.takes = [{ side: 'disagree', on: c.id, why: 'Expects more space' }, { side: 'disagree', on: 'slow-boats' }, { side: 'agree', on: 'f8' }, { side: 'agree', says: 'A bank expects higher rents.', src: [{ url: 'https://example.com/a', host: 'example.com' }] }] as typeof b1.takes;
  b1.stand = slow.stand = 'contested';
  const y = explore(deskModel(d, true)), at = (k: string) => y.item.get(k)!, sides = holders(y, 'b1');
  const keys = sides.flatMap(h => (h.k ? [h.k] : [])); assert.equal(new Set(keys).size, keys.length);
  assert.deepEqual(count(y, at('belief:b1')), { agree: sides.filter(h => h.side === 'agree').length, disagree: sides.filter(h => h.side === 'disagree').length });
  assert.ok(sides.some(h => h.k === `forecast:${c.id}` && h.side === 'disagree') && sides.some(h => !h.k && h.says));
  assert.ok(sides.some(h => h.k === 'fact:f8' && h.side === 'agree'), 'a fact that reports a view');
  assert.ok(holders(y, 'slow-boats').some(h => h.k === 'belief:b1' && h.side === 'disagree'), 'a conflict between two beliefs holds both ways');
  for (const k of [`forecast:${c.id}`, maker(y, firm.id), 'belief:slow-boats']) assert.ok(stands(y, at(k)).some(o => o.k === 'belief:b1' && o.view === 'disagree'), k);
  assert.deepEqual(contested(y, y.all.belief).map(o => o.i.id), ['b1', 'slow-boats'], 'our own beliefs come first');
  assert.equal(contested(x, x.all.belief).length, 0);
});

test('the top row takes seven or eight broad themes, and one that grew may say since when and why', () => {
  const d = raw(), grew = { since: '2026-01-02', why: 'Its topics name the same companies.' };
  for (const n of [7, 8]) {
    const file: Desk = { ...d, themes: Array.from({ length: n }, (_, k) => ({ id: `wide${k}`, name: `Wide ${k}`, order: k + 1, broad: true, ...(k === n - 1 ? grew : {}) })) }, y = explore(deskModel(file, true));
    const check = deskSchema(); assert.ok(check(file), JSON.stringify(check.errors));
    assert.equal(tabs(y).filter(t => t.top).length, n);
    assert.equal(menu(y).find(i => i.kind === 'theme')!.n[''], n);
  }
});

test('a theme leads from what is affected to the companies and ideas, and a wrong id does not pass', () => {
  const d = raw(), t = d.themes.find(o => o.leads_to)!;
  assert.deepEqual(loose(d), []);
  for (const l of t.leads_to!) assert.ok(x.item.has(keyOf(x.m, l.thing)) && l.companies.every(c => x.item.has(keyOf(x.m, c))), l.thing);
  const bad = (change: object) => loose({ ...d, themes: d.themes.map(o => (o === t ? { ...o, leads_to: [{ ...t.leads_to![0], ...change }] } : o)) }).length;
  for (const c of [{ thing: 'nobody' }, { facts: ['nobody'] }, { companies: ['nobody'] }, { ideas: ['nobody'] }]) assert.equal(bad(c), 1, JSON.stringify(c));
  assert.deepEqual(look(undefined, 'Supply risk'), { mark: 'risk', tone: 'more' }); assert.equal(look(undefined, 'Demand up').tone, 'bull'); assert.equal(look({ economy: 'main' }, 'Price up').tone, 'more');
});
