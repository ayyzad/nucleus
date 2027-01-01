/** Facts from articles: the right page of the right ones, without opening months that have nothing to give. */
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { deskModel } from '@/lib/desk/model';
import { deskFiles } from '@/lib/desk/store';
import { foundMenu, menu, within } from '@/lib/explore/menu';
import { explore } from '@/lib/explore/model';
import { briefOf, PAGE, pageOf, sum, type Want } from '@/lib/found/pick';
import { foundFiles, type Found } from '@/lib/found/store';

const make = (month: string, n: number): Found[] => Array.from({ length: n }, (_, i) => ({ id: `${month}-${String(i).padStart(3, '0')}`, kind: i % 3 ? 'event' : 'deal', says: 'x', on: `${month}-${String(28 - Math.floor(i / 10)).padStart(2, '0')}`, themes: i % 2 ? ['a'] : ['a', 'b'], from: [] }));
const all = [make('2026-12', 70), make('2026-11', 20), make('2026-10', 90)], opened: number[] = [], months = all.map((l, n) => ({ brief: briefOf(l), open: async () => { opened.push(n); return l; } })), tally = months.flatMap(m => m.brief.tally), flat = all.flat();

test('the pages together hold every fact that was asked for, once and in order', async () => {
  for (const w of [{}, { kind: 'deal' }, { themes: ['b'] }, { themes: ['a', 'b'], kind: 'event' }, { when: '2026-11' }, { when: '2026-12-27' }] as Want[]) {
    const want = flat.filter(f => (!w.kind || f.kind === w.kind) && (!w.when || f.on.startsWith(w.when)) && (!w.themes || f.themes.some(t => w.themes!.includes(t)))).map(f => f.id), got: string[] = [];
    assert.equal(sum(tally, w), want.length);
    for (let p = 1; p <= Math.ceil(want.length / PAGE); p++) { const page = await pageOf(months, w, p); assert.ok(page.length && page.length <= PAGE); got.push(...page.map(f => f.id)); }
    assert.deepEqual(got, want);
  }
});
test('only the months a page takes from are opened', async () => {
  opened.length = 0; await pageOf(months, {}, 1); assert.deepEqual(opened, [0]);
  opened.length = 0; await pageOf(months, { when: '2026-10' }, 1); assert.deepEqual(opened, [2]);
  opened.length = 0; assert.deepEqual(await pageOf(months, {}, 9), []); assert.deepEqual(opened, []);
});
test('made-up facts show only with the made-up research, and each speaks to something that is there', async () => {
  const held = await foundFiles().held().then(async h => (await Promise.all(h.map(m => foundFiles().read(m.month)))).flat());
  const root = mkdtempSync(join(tmpdir(), 'found-')); mkdirSync(join(root, 'sample', 'desk'), { recursive: true }); writeFileSync(join(root, 'sample', 'desk', 'findings.json'), JSON.stringify(make('2026-12', 3)));
  assert.equal((await foundFiles(root).held())[0].n, 3);
  mkdirSync(join(root, 'data', 'desk'), { recursive: true }); writeFileSync(join(root, 'data', 'desk', 'research.json'), '{}'); assert.deepEqual(await foundFiles(root).held(), []);
  if (!held.length) return;
  const x = explore(deskModel(await deskFiles().read(), true)), t = briefOf(held).tally, list = foundMenu(x, menu(x), t), entry = list.find(l => l.path === 'articles')!;
  assert.ok(held.every(f => !f.about || x.item.has(f.about.replace('/', ':')))); assert.equal(entry.n[''], held.length); assert.ok(entry.n[x.themes[0].id] <= held.length); assert.ok(within(x, x.themes[0].id)!.includes(x.themes[0].id));
  assert.equal(foundMenu(x, menu(x), []).length, menu(x).length, 'nothing to show, no entry');
});
