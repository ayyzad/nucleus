/** Search: names at once, then by words and by meaning, on the site itself. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import type { SearchItem } from '@/components/ctx';
import { industries } from '@/industries';
import { join } from '@/industries/types';
import { deskModel } from '@/lib/desk/model';
import { getModel } from '@/lib/model';
import { find, finder, near, stem } from '@/lib/search/find';
import { industryFinder, industryItems } from '@/lib/search/industry';
import { alike, meaning } from '@/lib/search/meaning';
import { listFor } from '@/lib/search/merge';
import { ranker } from '@/lib/search/rank';
import { researchFinder, researchItems } from '@/lib/search/research';

const docs = [
  { id: 'cu', name: 'Copper', text: 'The metal in wires, motors and power lines' }, { id: 'desal', name: 'Fresh water from the sea', text: 'Plants that turn seawater into drinking water' },
  { id: 'rates', name: 'Interest rates', text: 'What it costs to borrow' }, { id: 'robot', name: 'Humanoid robots', text: 'Robots with a body like a person’s' }, { id: 'acme', name: 'Acme Holdings', ticker: 'ACMX', text: 'Makes drones', near: ['Copper'] },
], f = finder(docs), first = (q: string) => find(f, q)[0]?.id;

test('texts about the same thing point the same way, whatever their words', () => {
  const [a, b, c] = ['The central bank raised borrowing costs', 'interest rate increase', 'a new kind of fish'].map(meaning);
  assert.ok(alike(a, b) > alike(a, c) + 0.2); assert.ok(Math.abs(alike(a, a) - 1) < 1e-5);
  assert.equal(alike(meaning(''), a), 0);
});

test('search finds what is meant, not only what is written', () => {
  assert.equal(first('desalination'), 'desal'); assert.equal(first('mortgages and loans'), 'rates'); assert.equal(first('unmanned aircraft'), 'acme');
});

test('names, tickers, half words and typos still work', () => {
  assert.equal(first('acmx'), 'acme'); assert.equal(first('copp'), 'cu'); assert.equal(first('coper'), 'cu'); assert.equal(first('humaniod robots'), 'robot');
  assert.ok(near('nvida', 'nvidia', 1) && near('teh', 'the', 1) && !near('lake', 'cakes', 1)); assert.equal(stem('mines'), stem('mine') === 'mine' ? 'min' : stem('mine')); assert.equal(stem('glass'), 'glass');
});

test('a topic named in the search comes first, then what is in it, the best linked before the rest', () => {
  assert.equal(new Set(['enriched', 'enricher', 'enrichers', 'enrichment'].map(stem)).size, 1); assert.equal(stem('water'), 'water');
  const g = finder([{ id: 't', name: 'Enrichment', text: 'Plants with centrifuges', within: ['t'], links: 2 }, { id: 'big', name: 'Centrus', text: 'Runs a plant in Ohio', within: ['t'], links: 20 }, { id: 'small', name: 'Hexa', text: 'Runs a plant in Ohio', within: ['t'], links: 1 }, { id: 'mine', name: 'Uranium Mining Group', text: 'Digs up uranium', links: 30 }]);
  assert.deepEqual(find(g, 'uranium enrichment').map(h => h.id).filter(i => i !== 'mine'), ['t', 'big', 'small']);
});

test('nothing is found for made-up words or for nothing', () => {
  assert.deepEqual(find(f, 'xqzzkv'), []); assert.deepEqual(find(f, '   '), []); assert.deepEqual(find(finder([]), 'copper'), []); assert.deepEqual(find(f, '%&"()'), []);
});

test('an exact name or ticker comes first, and nothing is listed twice', () => {
  const item = (id: string, name: string, hint: string, more: Partial<SearchItem> = {}): SearchItem => ({ id, name, hint, href: '', kind: null, ticker: null, focus: false, deg: 0, ...more });
  const items = [item('n', 'Kratos wins an order', 'News'), item('k', 'Kratos', 'Company', { ticker: 'KTOS' }), item('d', 'Military drones', 'Topic'), item('x', 'Kratos', 'Company', { away: true })];
  const ids = (q: string, hits: { id: string; fit: number }[] | null) => listFor(items, q, hits).map(i => i.id);
  assert.equal(ids('ktos', [{ id: 'd', fit: 1 }])[0], 'k'); assert.deepEqual(ids('kratos', [{ id: 'n', fit: 1.2 }, { id: 'd', fit: 0.5 }]), ['k', 'x', 'n', 'd']);
  assert.deepEqual(ids('kratos', null), ['k', 'n', 'x'], 'names work before the site has answered'); assert.deepEqual(ids('weapons', [{ id: 'gone', fit: 1 }, { id: 'd', fit: 0.6 }]), ['d'], 'an item this reader cannot see is left out');
});

test('everything in the lists can be found by its own name', () => {
  const m = deskModel(JSON.parse(readFileSync('sample/desk/research.json', 'utf8')), true), raw = JSON.parse(readFileSync('sample/nuclear.json', 'utf8')), n = getModel(join(industries[0], raw, true));
  for (const [items, fi] of [[researchItems(m), researchFinder(m)], [industryItems(n), industryFinder(n)]] as const) {
    assert.ok(items.length > 20); assert.equal(new Set(items.map(x => x.item.id)).size, items.length);
    for (const { item } of items) assert.ok(listFor(items.map(x => x.item), item.name, find(fi, item.name)).slice(0, 5).some(i => i.name === item.name), item.name);
  }
});

test('the ranking model changes only the order, and without it nothing breaks', async () => {
  let t = 0, asked: { model: string; documents: string[] }[] = [], say: (n: number) => Response | Promise<Response> = n => Response.json({ results: Array.from({ length: n }, (_, i) => ({ index: n - 1 - i })) });
  const fake = (async (_: string, o: RequestInit) => { const b = JSON.parse(String(o.body)); asked.push(b); return say(b.documents.length); }) as unknown as typeof fetch;
  const make = (key: string | null = 'k') => ranker({ fetch: fake, key: async () => key, now: () => t }), g = finder(docs), q = 'metal wires and drones', plain = find(g, q, 40), rank = make();
  assert.ok(plain.length > 1);
  const best = await rank(g, q);
  assert.deepEqual(best!.map(h => h.id), plain.map(h => h.id).reverse()); assert.deepEqual(best!.map(h => h.fit), plain.map(h => h.fit), 'the best place keeps the best fit');
  assert.deepEqual((await make()(g, q, 0))!.map(h => h.id), plain.map(h => h.id), 'without trust in it, our own order'); asked = asked.slice(0, 1);
  await rank(g, ` ${q.toUpperCase()} `); assert.equal(asked.length, 1, 'the same search asks once');
  // five a minute for each of two models, then no more until the minute is over
  asked = []; for (let i = 0; i < 12; i++) await rank(finder(docs), q);
  assert.equal(asked.length, 9); assert.equal(asked.filter(a => a.model.startsWith('cohere')).length, 5); assert.equal(await rank(finder(docs), q), null);
  t = 60_000; assert.ok(await rank(finder(docs), q));
  assert.equal(await make(null)(g, q), null, 'no key'); assert.equal(await rank(g, 'xqzzkv'), null, 'nothing found, nothing asked');
  say = () => new Response('', { status: 429 }); const limited = make(); assert.equal(await limited(g, q), null);
  say = n => Response.json({ results: [{ index: 1 }, { index: n + 5 }, { index: 1 }] }); assert.deepEqual((await limited(g, q))!.map(h => h.id), [plain[1], plain[0], ...plain.slice(2)].map(h => h.id), 'a miss is tried again, and what the model leaves out stays');
  say = () => { throw new Error('down'); }; assert.equal(await make()(g, q), null);
});
