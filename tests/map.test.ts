import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cardOf } from '@/lib/card';
import { getModel } from '@/lib/model';
import { MAP, pins, spotOf } from '@/lib/places';
import { config, ind, sample } from './data';
import { join } from '@/industries/types';

const m = getModel(ind);

test('every city in the sample is on the map, and inside its frame', () => {
  const all = m.E.filter(e => e.location?.city);
  assert.ok(all.length);
  for (const e of all) { const s = spotOf(e.location); assert.ok(s, `${e.id}: run npm run places`); assert.ok(s.x > 0 && s.x < MAP.w && s.y > 0 && s.y < MAP.h); }
  assert.equal(spotOf(null), null);
});

test('towns part as you come closer, and nobody is lost on the way', () => {
  const at = (x: number, id: string) => ({ id, spot: { name: `T${x}`, x, y: 10 } }), all = [at(10, 'a'), at(10, 'b'), at(11, 'c'), { id: 'd', spot: null }];
  const far = pins(all, 1), near = pins(all, 40);
  assert.deepEqual(far.map(p => [p.items.length, p.towns]), [[3, 2]]);
  assert.deepEqual(near.map(p => p.items.length), [2, 1]);
});

test('the side panel lists every link of a name, except the one to its step', () => {
  for (const n of m.nodes.filter(x => x.type !== 'stage')) {
    const c = cardOf(ind.lens, n, m.rels.get(n.id)!.map(m.edge), id => m.nodeById.get(id));
    assert.equal(c.groups.flatMap(g => g.links).length, m.rels.get(n.id)!.filter(r => !m.edge(r).hub).length, n.id);
  }
});

test('"The round was not stated" goes once another source names the round', () => {
  const d = sample(), round = d.kb.entities.find(e => e.financing_details)!, co = round.financing_details!.issuer_entity_id;
  const base = d.kb.relationships.find(r => r.to_id === round.id && r.from_id !== co)!, note = 'The round was not stated.';
  const plain = { ...base, id: 'x1', type: 'INVESTS_IN', to_id: co, properties: { ...base.properties, scope_note: note } };
  const other = d.kb.entities.find(e => e.entity_type === 'company' && e.id !== co && !d.kb.relationships.some(r => r.from_id === e.id && d.kb.entities.find(x => x.id === r.to_id)?.financing_details?.issuer_entity_id === co))!;
  d.kb.relationships.push(plain, { ...plain, id: 'x2', from_id: other.id });
  const n = getModel(join(config, d));
  assert.equal(n.scopeNote(plain), null);
  assert.equal(n.scopeNote({ ...plain, id: 'x2', from_id: other.id }), note);
});
