import assert from 'node:assert/strict';
import { test } from 'node:test';
import { join, type NewsItem } from '@/industries/types';
import { configCheck } from '@/lib/check';
import { race } from '@/lib/flow';
import { getModel } from '@/lib/model';
import { addNews, headlines, newsAbout, reach, storyKey, storyOf } from '@/lib/news';
import { investors } from '@/lib/invest';
import { subjects } from '@/lib/research/context';
import { config, ind, sample } from './data';

const [a, b] = ind.kb.entities.filter(e => e.entity_type === 'company').map(e => e.id);
const day = (back: number) => new Date(Date.parse(getModel(ind).asOf) - back * 86_400_000).toISOString().slice(0, 10);
const item = (n: number, back: number, about: string[], top?: boolean): NewsItem => ({ date: day(back), title: `Story ${n}`, url: `https://example.com/${n}`, publisher: 'Example', about, ...(top ? { top } : {}) });
const model = (news: NewsItem[]) => { const d = sample(); return getModel(join(config, { ...d, picks: { ...d.picks, news } })); };

test('an entry shows its five latest headlines, newest first', () => {
  const m = model([1, 2, 3, 4, 5, 6, 7].map(n => item(n, 10 - n, [a])));
  assert.deepEqual(newsAbout(m, a).map(x => x.title), [7, 6, 5, 4, 3].map(n => `Story ${n}`));
  assert.deepEqual(newsAbout(m, b), []);
});

test('the overview takes big, recent stories, one about each name', () => {
  const m = model([item(1, 1, [a], true), item(2, 2, [a, b], true), item(3, 3, [b], true), item(4, 1, [b]), item(5, 60, [b], true)]);
  assert.deepEqual(headlines(m).map(x => x.title), ['Story 1', 'Story 3']);
});

test('a page is kept once, and only the ten latest about anybody stay', () => {
  const old = Array.from({ length: 12 }, (_, i) => item(i, i, [a]));
  const all = addNews(old, [{ ...item(0, 0, [a]), title: 'Renamed' }, item(99, 90, [b])]);
  assert.equal(all.length, 11); assert.equal(all.filter(x => x.url.endsWith('/0')).length, 1); assert.equal(all[0].title, 'Renamed');
});

test('a headline about a name that is not in the data is refused', () => {
  const d = sample(), bad = join(config, { ...d, picks: { ...d.picks, news: [item(1, 1, ['nobody'])] } });
  assert.ok(configCheck(bad).some(p => p.includes('nobody')));
});

test('naming an owner does not name its plant', () => {
  const d = sample(), owner = d.kb.entities.find(e => e.id === a)!;
  d.kb.entities.push({ ...structuredClone(owner), id: 'plant_x', name: `Quillbrook Works (${owner.name})` });
  const x = join(config, d);
  assert.deepEqual(subjects(x, `${owner.name} signs a contract`), [a]);
  assert.ok(subjects(x, `Quillbrook Works of ${owner.name} opens`).includes('plant_x'));
});

test('the race shows buyers, fuel makers and would-be buyers straight from the links', () => {
  const d = sample(), base = getModel(ind), race0 = config.overview!.race!;
  const topic = [...base.topicById.values()].find(x => x.core.some(id => base.get(id).entity_type === 'company' && !base.get(id).listing?.ticker))!;
  const runner = topic.core.find(id => base.get(id).entity_type === 'company' && !base.get(id).listing?.ticker)!;
  const [buyer, maker, friend] = d.kb.entities.filter(e => e.entity_type === 'company' && e.id !== runner && !base.rels.get(e.id)!.some(r => r.from_id === runner || r.to_id === runner)).map(e => e.id);
  const e = d.kb.entities.find(x => x.id === runner)!, model = d.kb.entities.flatMap(x => x.dates)[0];
  e.dates.push({ ...structuredClone(model), id: `${runner}_d99`, event_key: 'critical', label: 'Went critical', event_type: 'technical_milestone', is_target: false, date_precision: 'day', start_date: day(5), end_date: day(5) });
  d.kb.entities.find(x => x.id === friend)!.roles = ['offtaker_customer'];
  const link = d.kb.relationships[0], add = (id: string, from: string, type: string) => d.kb.relationships.push({ ...structuredClone(link), id, from_id: from, type, to_id: runner, modality: 'confirmed', properties: { ...link.properties, market_segment: null, scope_note: null } } as typeof link);
  add('r9001', buyer, 'OFFTAKES_POWER_FROM'); add('r9002', maker, 'FABRICATES_FUEL_FOR'); add('r9003', friend, 'PARTNERS_WITH'); add('r9004', buyer, 'PARTNERS_WITH');
  const got = race(getModel({ ...join(config, d), focus: undefined, overview: { ...config.overview!, race: { ...race0, topic: topic.id } } })).find(r => r.id === runner)!;
  assert.ok(got.buyers.includes(buyer)); assert.ok(got.fuel.some(f => f.id === maker));
  assert.ok(got.partners.some(x => x.id === friend)); assert.ok(!got.partners.some(x => x.id === buyer));
});

test('a story has an address of its own and reaches the other side of each deal once', () => {
  const m = getModel(ind), deal = m.R.find(r => r.type === 'SUPPLIES_FUEL' && r.modality !== 'historical' && m.get(r.from_id).entity_type === 'company' && m.get(r.to_id).entity_type === 'company')!, x = item(1, 1, [deal.from_id]);
  const n = model([x]), got = reach(n, x), all = [...got.who, ...got.gov, ...got.feeds, ...got.buys, ...got.rivals, ...got.partners];
  assert.equal(storyOf(n, storyKey(x))?.title, 'Story 1'); assert.equal(storyOf(n, 'nothing'), undefined);
  assert.ok(got.buys.includes(deal.to_id)); assert.equal(new Set(all).size, all.length);
});

test('an investor can be looked up as a firm or as the person who did the deal', () => {
  const all = investors(getModel(ind)), firm = all.find(x => x.group !== 'Individuals' && x.stakes.some(s => s.people.length))!, s = firm.stakes.find(y => y.people.length)!;
  const person = all.find(x => x.id === s.people[0] && x.group === 'Individuals')!;
  assert.ok(person.stakes.some(y => y.via === firm.id && y.company === s.company));
  assert.ok(!person.mates.some(y => y.id === firm.id)); assert.equal(new Set(all.map(x => x.id)).size, all.length);
});
