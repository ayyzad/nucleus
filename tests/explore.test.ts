/** The linked items behind the research pages: every link reads from both ends, every item has a page, and nothing says what we decided about an idea. */
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { deskModel } from '@/lib/desk/model';
import type { Desk } from '@/lib/desk/types';
import { menu, tabs } from '@/lib/explore/menu';
import { explore, GROUPS, LISTS } from '@/lib/explore/model';
import { go, scope, to } from '@/lib/explore/scope';
import { shelves } from '@/lib/explore/shelf';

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

test('an address keeps the theme and the way of looking, and drops what is not known', () => {
  assert.equal(to('ideas'), '/research/ideas'); assert.equal(to('ideas', 'ai'), '/research/ideas?theme=ai'); assert.equal(to('facts?cause=war', 'ai', 'map'), '/research/facts?cause=war&theme=ai&view=map'); assert.equal(to('themes/ai', 'nuclear'), '/research/themes/ai');
  const s = scope(x, { theme: 'nowhere', view: 'sideways' }); assert.equal(s.theme, undefined); assert.equal(s.view, 'explore');
  assert.ok(go(scope(x, { view: 'map' }), 'ideas/a').endsWith('view=map')); assert.ok(!go(scope(x, { view: 'page' }), 'ideas/a').includes('view'), 'a link on a page opens in Explore');
});

test('the Library shows only what there is something on', () => {
  const d = raw(), all = shelves(d); assert.ok(all.length > 5); assert.ok(all.every(b => b.n > 0 && b.holds.length > 0));
  assert.ok(!shelves({ ...d, videos: [], reports: [] }).some(b => b.path === 'videos' || b.path === 'reports'));
});
