import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fitLabels } from '../components/graph/labels';
import type { FlowNode } from '../components/graph/nodes';

// 300 dots in a spiral, packed tightly enough that most names do not fit
const dots = Array.from({ length: 300 }, (_, i) => {
  const a = i * 2.4, r = 26 * Math.sqrt(i), size = i % 9 ? 8 : 20;
  return { id: `n${i}`, type: 'dot', position: { x: r * Math.cos(a), y: r * Math.sin(a) }, width: size, height: size, data: { n: { short: `Company ${i}`, ticker: i % 4 ? null : 'ABCD' } } } as unknown as FlowNode;
});

test('pointing at a name does not move it, or the page flashes under a still pointer', () => {
  for (const zoom of [.4, .8, 1.6]) {
    const rest = fitLabels(dots, zoom);
    assert.ok(rest.size > 20 && rest.size < dots.length);
    for (const [at, side] of rest) {
      const near = new Set([at, ...dots.filter((_, i) => (i + at.length) % 23 === 0).map(d => d.id)]);
      const lit = fitLabels(dots, zoom, { at, side, near, rest });
      assert.equal(lit.get(at), side, `${at} at zoom ${zoom}`);
      for (const [id, s] of lit) if (!near.has(id)) assert.equal(s, rest.get(id), `${id} moved while ${at} was lit`);
    }
  }
});
