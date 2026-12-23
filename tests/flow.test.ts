/** The overview page: who is joined to whom, and the three panels under the chain. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { join } from '@/industries/types';
import { buildout, drawChain, flowData, lead, race, trace } from '@/lib/flow';
import { backersOf, chainRead } from '@/lib/invest';
import { getModel } from '@/lib/model';
import { config, ind, sample } from './data';

const m = getModel(ind), d = flowData(m);

test('every tie joins two different actors that are on the page', () => {
  const ids = new Set(d.actors.map(a => a.id));
  assert.ok(d.ties.length);
  d.ties.forEach(t => assert.ok(ids.has(t.from) && ids.has(t.to) && t.from !== t.to, `${t.from} ${t.kind} ${t.to}`));
});

test('every player of the chain is an actor, at each step it counts at', () => {
  chainRead(m).forEach((s, i) => { s.members.forEach(x => assert.ok(d.actors.find(a => a.id === x.id)!.steps.includes(i), x.id)); if (s.kind !== 'support') assert.equal(d.steps[i].total, s.members.length); });
});

test('a buyer never comes out as the supplier', () => {
  const r = m.R.find(x => x.type === 'OFFTAKES_POWER_FROM' && d.actors.some(a => a.id === x.from_id) && d.actors.some(a => a.id === x.to_id));
  if (r) assert.ok(d.ties.some(t => t.kind === 'supply' && t.from === r.to_id && t.to === r.from_id) && !d.ties.some(t => t.kind === 'supply' && t.from === r.from_id && t.to === r.to_id));
});

test('a topic draws its own players and only direct neighbours', () => {
  for (const t of [null, ...d.topics]) {
    const g = drawChain(d, t?.core ?? null, 4), shown = g.cols.flatMap(c => c.shown);
    assert.equal(new Set(shown).size, shown.length);
    g.cols.forEach(c => assert.ok(c.shown.length <= 4));
    g.ties.forEach(x => assert.ok(shown.includes(x.from) && shown.includes(x.to) && (g.core.has(x.from) || g.core.has(x.to))));
  }
});

test('tracing follows supply both ways but does not wander along partnerships', () => {
  const tie = (from: string, to: string, kind: 'supply' | 'ties') => ({ from, to, kind, fwd: false });
  const all = [tie('a', 'b', 'supply'), tie('b', 'c', 'supply'), tie('c', 'x', 'ties'), tie('b', 'p', 'ties'), tie('a', 'z', 'supply')];
  assert.deepEqual([...trace(all, 'b', () => 0)].map(t => t.from + t.to).sort(), ['ab', 'bc', 'bp']);
});

test('the build-out adds up to what runs and what is announced', () => {
  const b = buildout(m)!;
  assert.equal(b.cols[0].total, b.running);
  assert.equal(b.cols.at(-1)!.total, b.running + b.announced);
  b.cols.forEach((c, i) => i && assert.ok(c.total >= b.cols[i - 1].total));
});

test('a country only leads a step if the unknowns could not overturn it', () => {
  const l = lead(m)!;
  chainRead(m).filter(s => s.kind !== 'support').forEach((s, i) => assert.equal(l.rows[i].parts.flat().length + l.rows[i].unknown.length, s.members.length));
  const x = sample();
  x.kb.entities.forEach(e => { if (e.location) e.location.country_code = null; });
  assert.match(lead(getModel(join(config, x)))!.title, /at 0 of/);
});

test('players are counted by region, with Russia outside Europe', () => {
  const count = (cc: string) => { const x = sample(); x.kb.entities.forEach(e => { if (e.location) e.location.country_code = cc; }); const l = lead(getModel(join(config, x)))!; return l.regions.filter((_, i) => l.rows.some(r => r.parts[i].length)); };
  assert.deepEqual(['US', 'CN', 'FR', 'RU', 'KZ'].map(count), [['United States'], ['China'], ['Europe'], ['Rest of world'], ['Rest of world']]);
});

test('the race leaves out listed companies and anything older than a year', () => race(m).forEach(r => assert.ok(!m.get(r.id).listing?.ticker && r.date >= `${+m.asOf.slice(0, 4) - 1}`)));

test('a player lists every investor on file, not only those on the chain', () => {
  const n = d.actors.reduce((s, a) => { const want = backersOf(m, a.id).filter(b => b.group !== 'Government').map(b => b.id); assert.deepEqual(d.about[a.id].backers.map(b => b.id).sort(), want.sort()); return s + want.length; }, 0);
  assert.ok(n > 0);
});

test('tracing a fuel maker reaches the enricher that sells to its customer', () => {
  const s = (from: string, to: string) => ({ from, to, kind: 'supply' as const, fwd: false }), step = (id: string) => ['enricher', 'maker', 'reactor'].findIndex(x => id.startsWith(x));
  const all = [s('enricher', 'reactor'), s('maker', 'reactor'), s('maker2', 'reactor'), s('enricher', 'reactor2')];
  assert.deepEqual([...trace(all, 'maker', step)].map(t => t.from + t.to).sort(), ['enricherreactor', 'makerreactor']);
});

test('tracing an enricher reaches the maker of its customer’s fuel, and its own supplier at the same step', () => {
  const s = (from: string, to: string) => ({ from, to, kind: 'supply' as const, fwd: false }), step = (id: string) => ['enricher', 'maker', 'reactor'].findIndex(x => id.startsWith(x));
  const all = [s('enricher2', 'enricher'), s('enricher', 'reactor'), s('maker', 'reactor'), s('maker2', 'reactor2')];
  assert.deepEqual([...trace(all, 'enricher', step)].map(t => t.from + t.to).sort(), ['enricher2enricher', 'enricherreactor', 'makerreactor']);
});

test('rules and awards always run from the overseer', () => d.ties.filter(t => t.kind === 'rules').forEach(t => { const at = (id: string) => d.actors.find(a => a.id === id)!.step; assert.ok(at(t.from) < 0 || at(t.to) >= 0, `${t.from} > ${t.to}`); }));

test('a step beside the chain is listed apart and never drawn on it', () => {
  const x = sample(), base = x.kb.entities.find(e => e.id === 'stage_1')!, maker = x.kb.entities.find(e => e.entity_type === 'company' && !x.kb.relationships.some(r => r.from_id === e.id && r.type === 'OPERATES_AT'))!, buyer = x.kb.relationships.find(r => r.type === 'OPERATES_AT' && r.to_id === 'stage_6')!;
  x.kb.entities.push({ ...structuredClone(base), id: 'stage_transport', name: 'Transport', metrics: base.metrics.map(q => ({ ...q, id: 'stage_transport_m01', value: 15 })) });
  x.kb.relationships.push({ ...structuredClone(buyer), id: 'r9001', from_id: maker.id, to_id: 'stage_transport' }, { ...structuredClone(buyer), id: 'r9002', from_id: maker.id, type: 'PROVIDES_SERVICES_TO', to_id: buyer.from_id });
  const n = getModel(join(config, x)), f = flowData(n);
  assert.equal(f.steps.length, d.steps.length); assert.deepEqual(f.beside.find(s => s.id === 'stage_transport')!.ids, [maker.id]);
  assert.equal(f.actors.find(a => a.id === maker.id)!.step, -2);
  assert.ok(f.ties.some(t => t.kind === 'supply' && t.from === maker.id && t.to === buyer.from_id));
  assert.ok(!drawChain(f, null).cols.some(c => c.shown.includes(maker.id)));
});
