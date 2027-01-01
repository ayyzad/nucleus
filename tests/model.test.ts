import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { join, type Dataset } from '@/industries/types';
import { along, around, chainLayout, columnLayout, egoLayout, forceLayout, groupLayout, hopSet, shortestPaths, shortLayout, steps, type Placed } from '@/components/graph/layout';
import { configCheck, integrity } from '@/lib/check';
import { capacityBars, pairings, supplyFlow } from '@/lib/focus';
import { fmtDate, human, metricValue, money, toCSV } from '@/lib/format';
import { backers, backersOf, chainRead, deals, investorLinks, isLoan, listedWaysIn, lookThrough, peopleRows, period, seats, trails } from '@/lib/invest';
import { lensRings, splitMoney } from '@/lib/lens';
import { BANDS, getModel } from '@/lib/model';
import { problemsIn } from '@/lib/updates/gate';
import { config, ind, sample } from './data';

const m = getModel(ind);
const lanes = [...m.lanes, ...BANDS];
const overlaps = (ps: Placed[]) => ps.filter((a, i) => ps.slice(i + 1).some(b => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h)).length;

test('the sample passes the whole gate', () => assert.deepEqual(problemsIn(config, sample()), []));

test('the example with real names holds public records only: no people, no investors, no deals', () => {
  const d = JSON.parse(readFileSync('examples/nuclear.json', 'utf8')) as Dataset;
  assert.deepEqual(problemsIn(config, d), []);
  assert.deepEqual(d.kb.entities.filter(e => ['person', 'investor', 'financing_round'].includes(e.entity_type)), []);
  assert.ok(Object.values(d.kb.sources).every(s => /^https:\/\/www\.(sec|energy|nrc)\.gov\//.test(s.url ?? '')));
  assert.ok(d.kb.relationships.every(r => r.type === 'FEEDS' || r.sources.length));
  assert.ok(!d.log.changes.length && !d.log.analyses.length);
});

test('a pick that names something missing is reported', () => {
  const d = sample();
  d.picks.focus!.enablers = ['nobody']; d.picks.topics = { haleu: { ids: ['no_one'] }, no_topic: {} }; d.picks.scopes = { triso: ['someone_else'] };
  assert.deepEqual(configCheck({ ...ind, ...d, focus: { ...ind.focus!, enablers: ['nobody'] } }), ['picks.scopes.triso names missing entity "someone_else"', 'picks.topics.haleu names missing entity "no_one"', 'picks.topics names missing topic "no_topic"', 'focus names missing entity "nobody"']);
});

test('integrity catches a broken link, a missing source and a wrong count', () => {
  const kb = structuredClone(ind.kb);
  kb.relationships[0].to_id = 'nobody'; kb.entities[0].sources = ['web:0000']; kb.meta.counts.entities = 1;
  const out = integrity(kb).join('\n');
  assert.match(out, /missing entity "nobody"/); assert.match(out, /missing source "web:0000"/); assert.match(out, /counts\.entities says 1/);
});

test('every entity lands in a real lane', () => {
  const ok = new Set(lanes.map(l => l.id));
  m.nodes.forEach(n => assert.ok(ok.has(n.lane), `${n.id} -> ${n.lane}`));
  assert.equal(m.laneOf('sample_army'), 'buyers'); // an agency that buys power is a buyer
  assert.equal(m.laneOf('sample_regulator'), 'oversight');
});

test('supply chain counts add up and leave out blocked projects', () => {
  for (const s of chainRead(m)) assert.equal(s.confirmed + s.planned + s.role, s.members.length, s.name);
  assert.ok(!chainRead(m)[0].members.some(x => x.id === 'sprucefold_mine'));
});

test('ownership percentages multiply down the chain', () => {
  const held = lookThrough(m, 'maplewend');
  assert.equal(held.find(h => h.id === 'larchmoor')!.pct, 70);
  assert.deepEqual([held.find(h => h.id === 'tamarind')!.via, held.find(h => h.id === 'tamarind')!.pct], [['larchmoor'], 35]);
  for (const e of m.E) for (const h of lookThrough(m, e.id)) assert.ok(h.pct == null || (h.pct > 0 && h.pct <= 100));
});

test('listed routes only ever name listed companies', () => {
  for (const e of m.E.filter(x => x.entity_type === 'company' && !x.listing)) for (const w of listedWaysIn(m, e.id)) assert.ok(m.get(w.id).listing?.ticker, `${e.id} via ${w.id}`);
});

test('TRISO capacity: running and announced match the plant figures', () => {
  const [fab] = capacityBars(m, ind.focus!);
  assert.equal(fab.running, 0.5); assert.equal(fab.announced, 13); assert.equal(fab.bars.length, ind.focus!.capacity[0].rows.length);
});

test('who fuels whom', () => {
  const rows = new Map(pairings(m, ind.focus!).map(r => [r.id, r]));
  assert.deepEqual(rows.get('junipence')!.makers.map(x => [x.id, x.fwd]), [['elmhollow', false]]);
  assert.deepEqual(rows.get('hazelquill')!.makers.map(x => [x.id, x.fwd]), [['elmfir_jv', true]]);
  assert.equal(rows.get('hazelquill')!.buyers.find(b => b.id === 'pinelark_river')!.note, '12 units'); // survives a second, bare link
  assert.deepEqual(rows.get('hazelquill')!.allocations, ['Round 1']);
  assert.deepEqual([rows.get('larchmoor')!.inputs, rows.get('larchmoor')!.allocations], [[], []]);
});

test('who fuels whom is drawn through the maker, never around it', () => {
  const flow = supplyFlow(m, ind.focus!), at = new Map(flow.columns.flatMap((c, i) => c.ids.map(id => [id, i] as const)));
  assert.ok(flow.edges.every(e => !(at.get(e.from) === 0 && at.get(e.to)! > 1)), 'a line skips the maker');
  assert.ok(flow.trails.every(t => t.every((id, i) => !i || at.get(id)! === at.get(t[i - 1])! + 1)), 'a route skips a column');
  const leg = flow.edges.find(e => e.from === 'dogthorn')!;
  assert.deepEqual([leg.to, leg.say, leg.fwd], ['elmhollow', `for ${m.nodeById.get('junipence')!.short}`, true]);
  assert.ok(flow.trails.some(t => t.join() === 'dogthorn,elmhollow,junipence,sample_army'));
  // nobody named yet: the gap is a card, not a line that jumps over the column
  const bare = structuredClone(sample()); bare.kb.relationships = bare.kb.relationships.filter(r => r.from_id !== 'elmhollow');
  const gap = supplyFlow(getModel(join(config, bare)), ind.focus!);
  assert.ok(gap.edges.some(e => e.from === 'dogthorn' && e.to === 'none:junipence')); assert.ok(gap.columns[1].ids.includes('none:junipence'));
});

test('each deal is counted once', () => {
  const ds = deals(m);
  assert.equal(new Set(ds.map(d => d.id)).size, ds.length);
  assert.equal(ds.filter(d => d.entity).length, m.E.filter(e => e.entity_type === 'financing_round').length);
  backers(m).forEach(b => assert.ok(!b.coInvestors.includes(b.id)));
});

test('people act for their firm or for themselves, never both in one deal', () => {
  const works = new Set(m.R.filter(r => r.type === 'WORKS_AT').map(r => `${r.from_id}>${r.to_id}`));
  for (const e of m.E.filter(x => x.entity_type === 'financing_round')) {
    const list = seats(m, e.id), firms = list.filter(s => m.get(s.id).entity_type !== 'person'), people = list.flatMap(s => s.people.map(p => [s.id, p.id] as const));
    assert.equal(new Set(list.map(s => s.id)).size, list.length, e.id);
    people.forEach(([firm, p]) => { assert.ok(works.has(`${p}>${firm}`), `${p} is not at ${firm}`); assert.ok(!list.some(s => s.id === p), `${p} counted twice in ${e.id}`); });
    assert.ok(firms.length || people.length === 0);
  }
});

test('one job per person and firm', () => {
  const jobs = m.R.filter(r => r.type === 'WORKS_AT').map(r => `${r.from_id}>${r.to_id}`);
  assert.equal(new Set(jobs).size, jobs.length);
  assert.equal(new Set(peopleRows(m).map(p => p.id)).size, peopleRows(m).length);
});

test('a known deal reads from both ends', () => {
  const fund = backersOf(m, 'hazelquill').find(b => b.id === 'willowdusk')!;
  assert.ok(fund.p.people.some(x => x.id === 'finn'));
  const finn = peopleRows(m).find(p => p.id === 'finn')!, jon = peopleRows(m).find(p => p.id === 'jon')!;
  assert.ok(finn.deals.some(d => d.firm === 'willowdusk' && d.company === 'hazelquill')); assert.deepEqual(finn.own, []);
  assert.equal(jon.own.length, 1); // no firm behind the money
});

test('events are split at the as-of date', () => {
  m.upcoming.forEach(e => assert.ok(e.end >= m.asOf));
  m.events.filter(e => e.phase === 'overdue').forEach(e => assert.ok(e.target && e.end < m.asOf));
});

test('layouts place every entity once with no overlapping cards', () => {
  const nodes = m.nodes.filter(n => n.type !== 'stage'), edges = m.edges.filter(e => !e.hub);
  for (const l of [chainLayout(nodes, lanes), groupLayout(nodes, g => g)]) { assert.equal(l.placed.length, nodes.length); assert.equal(overlaps(l.placed), 0); }
  for (const canvas of [{ w: 1170, h: 480 }, { w: 360, h: 520 }]) { // a picture of a few per step leaves nobody uncounted
    const l = shortLayout(nodes, steps(lanes), canvas);
    assert.equal(overlaps(l.placed), 0); assert.equal(l.placed.length + l.frames.reduce((n, x) => n + x.left!, 0), nodes.length);
  }
  const f = forceLayout(nodes, edges, lanes);
  assert.ok(f.placed.every(p => Number.isFinite(p.x) && Number.isFinite(p.y)));
  assert.deepEqual(f, forceLayout(nodes, edges, lanes), 'same input, same picture');
  for (const id of ['elmhollow', 'junipence', 'sample_energy_department', 'hazelquill', 'stage_6']) {
    const own = m.edges.filter(e => e.from === id || e.to === id), g = m.subgraph([id, ...own.flatMap(e => [e.from, e.to])]);
    const ego = egoLayout(g.nodes, id, lensRings(ind.lens, own, id));
    assert.equal(new Set(ego.placed.map(p => p.id)).size, g.nodes.length, id); assert.equal(overlaps(ego.placed), 0, id);
  }
  const cols = columnLayout(nodes, edges, [{ id: 'a', title: 'A', ids: ['cedarfen', 'dogthorn'] }, { id: 'b', title: 'B', ids: ['junipence', 'hazelquill', 'larchmoor'] }]);
  assert.equal(cols.placed.length, 5); assert.equal(overlaps(cols.placed), 0);
});

test('a company is drawn with each investor in its rounds, once, apart from the rounds', () => {
  for (const id of ['hazelquill', 'junipence', 'firlode']) {
    const links = investorLinks(m, id), want = backersOf(m, id).filter(b => b.group !== 'Government').map(b => b.id), type = (x: string) => m.get(x).entity_type;
    const own = [...m.edges.filter(e => e.from === id || e.to === id), ...links], g = m.subgraph([id, ...own.flatMap(e => [e.from, e.to])]);
    assert.ok(links.length > 1, id); assert.ok(links.every(l => l.note && l.to === id && l.type === 'INVESTS_IN')); assert.equal(new Set(own.map(e => e.id)).size, own.length);
    const pays = new Set(own.filter(e => e.type === 'INVESTS_IN' && e.to === id).map(e => e.from)), rings = splitMoney(lensRings(ind.lens, own, id), x => pays.has(x), x => type(x) === 'financing_round');
    const drawn = rings.flatMap(r => r.ids); assert.ok(want.every(x => drawn.includes(x)), id); assert.equal(new Set(drawn).size, drawn.length, id);
    assert.ok(rings.find(r => r.title === 'Funding rounds')!.ids.every(x => type(x) === 'financing_round')); assert.ok(rings.find(r => r.title === 'Investors')!.ids.every(x => type(x) !== 'financing_round'));
    const ego = egoLayout(g.nodes, id, rings); assert.equal(new Set(ego.placed.map(p => p.id)).size, g.nodes.length, id); assert.equal(overlaps(ego.placed), 0, id);
  }
});

test('routes and neighbourhoods', () => {
  const edges = m.edges.filter(e => !e.hub);
  assert.ok(hopSet(edges, 'junipence', 1).size < hopSet(edges, 'junipence', 2).size);
  const routes = shortestPaths(edges, 'quincemark', 'elmhollow');
  assert.ok(routes.length); routes.forEach(({ path }) => { assert.equal(path[0], 'quincemark'); assert.equal(path.at(-1), 'elmhollow'); assert.equal(path.length, routes[0].path.length); });
  assert.deepEqual(shortestPaths(edges, 'junipence', 'junipence'), []);
});

test('formatting', () => {
  assert.equal(money(148_500_000), '$149M'); assert.equal(money(1e9), '$1B'); assert.equal(money(9.51), '$9.51'); assert.equal(money(11.5e9), '$11.5B');
  assert.equal(fmtDate('2027-07-01', 'half_year'), 'H2 2027'); assert.equal(fmtDate('2027-02-28', 'quarter'), 'Q1 2027'); assert.equal(fmtDate(null), '');
  assert.equal(human('series_b'), 'Series B'); assert.equal(human('leu_plus'), 'LEU plus'); assert.equal(human('ab1_annual_capacity'), 'AB-1 annual capacity'); assert.equal(human('phase_1_uf6'), 'Phase 1 UF6');
  assert.equal(metricValue({ value: null, min_value: 1, max_value: 5, qualifier: 'range', unit: 'MWe' }), '1–5');
  assert.equal(toCSV(['a'], [['x, "y"']]), 'a\n"x, ""y"""');
});

test('a round lights up the people behind each firm, and only those tied to it', () => {
  const e = (from: string, to: string) => ({ ...m.edges[0], id: `${from}${to}`, from, to }), edges = [e('p1', 'f'), e('p2', 'f'), e('f', 'r1'), e('f', 'r2'), e('c', 'r1'), e('c', 'r2')];
  const ways = [['p1', 'f', 'r1', 'c'], ['p2', 'f', 'r2', 'c']], got = along(edges, 'r1', ways)!;
  assert.deepEqual([...got.ids].sort(), ['c', 'f', 'p1', 'r1']); assert.deepEqual([...got.links].sort(), ['cr1', 'fr1', 'p1f']);
  assert.ok(!along(edges, 'p2', ways)!.ids.has('r1')); assert.equal(along(edges, 'x', ways), null);
  const all = trails(m); assert.ok(all.some(t => t.length === 4));
  for (const b of backers(m)) for (const p of b.positions) for (const h of p.people) if (h.rounds.length) assert.ok(all.filter(t => t[0] === h.id && t[1] === b.id && t[3] === p.company).every(t => h.rounds.includes(t[2])));
});

test('a backer lights up the company behind the round, and not the other backers', () => {
  const round = m.R.find(r => r.type === 'RAISED_FINANCING' && m.R.filter(x => x.to_id === r.to_id && x.type === 'PARTICIPATES_IN_FINANCING').length > 1)!, backers = m.R.filter(x => x.to_id === round.to_id && x.type === 'PARTICIPATES_IN_FINANCING').map(x => x.from_id);
  const edges = m.edges.filter(e => e.from === round.to_id || e.to === round.to_id), isRound = (id: string) => m.get(id).entity_type === 'financing_round';
  assert.deepEqual([...around(edges, backers[0], isRound).ids].sort(), [backers[0], round.to_id, round.from_id].sort());
  assert.ok(backers.every(b => around(edges, round.from_id, isRound).ids.has(b)));
});

test('money totals say which years they cover, what is recent and what has no date, and keep loans apart from grants', () => {
  const d = (date: string | null, amount: number, note = '', entity: string | null = null) => ({ date, amount, note, entity }) as ReturnType<typeof deals>[number];
  assert.deepEqual(period([d('2021-01-01', 5), d('2026-03-01', 7), d(null, 9), d('2025-06-30', 2)], '2026-06-30'), { first: '2021', last: '2026', undated: 1, year: 7 });
  assert.deepEqual(period([d(null, 1)], '2026-06-30'), { first: null, last: null, undated: 1, year: 0 });
  assert.ok(isLoan(d(null, 1, 'Loan guarantee for a restart')) && !isLoan(d(null, 1, 'Matching grant')) && !isLoan(d(null, 1, 'A loan', 'round')));
});
