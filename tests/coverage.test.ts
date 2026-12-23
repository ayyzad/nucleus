/** The coverage page: what is on file, what was looked for, and who is missing. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { join, type Coverage, type NameList } from '@/industries/types';
import { compare, EMPTY, lines, merge, nameKey, rubric, totals } from '@/lib/coverage';
import { flowData } from '@/lib/flow';
import { getModel } from '@/lib/model';
import { queries } from '@/lib/research/search';
import { problemsIn } from '@/lib/updates/gate';
import { config, ind, sample } from './data';

const m = getModel(ind), rows = rubric(m);
const list = (names: string[], step = 'stage_1'): NameList => ({ id: 'l', name: 'L', publisher: 'P', url: null, as_of: '2026', kind: 'outside', step, whole: true, read_at: '2026-12-23', fresh: 0, names });
const having = (coverage: Coverage) => { const d = sample(); d.picks = { ...d.picks, coverage }; return getModel(join(config, d)); };

test('every player has one row, and a mark for everything it needs', () => {
  assert.equal(rows.length, flowData(m).actors.filter(a => a.step !== -1).length);
  rows.forEach(r => { assert.ok(r.cells.length >= 8); assert.equal(r.done, r.cells.every(c => c.mark !== 'todo')); });
});

test('the first step needs no supplier and the last no customer', () => {
  const last = flowData(m).steps.length - 1;
  rows.forEach(r => { const mark = (id: string) => r.cells.find(c => c.id === id)!.mark; if (r.step === 0) assert.notEqual(mark('suppliers'), 'todo'); if (r.step === last) assert.notEqual(mark('customers'), 'todo'); });
});

test('a search that found nothing closes an item, and a fact on file always wins over it', () => {
  const r = rows.find(x => x.todo && x.cells.some(c => c.mark === 'on'))!, gap = r.cells.find(c => c.mark === 'todo')!.id, has = r.cells.find(c => c.mark === 'on')!.id;
  const after = rubric(having({ ...EMPTY, checked: { [r.id]: { at: '2026-12-23', none: { [gap]: 'Looked.', [has]: 'Looked.' } } } })).find(x => x.id === r.id)!;
  assert.equal(after.cells.find(c => c.id === gap)!.mark, 'none'); assert.equal(after.cells.find(c => c.id === has)!.mark, 'on'); assert.equal(after.todo, r.todo - 1);
});

test('names match however the company is written, and a name nobody decided on is missing', () => {
  const e = m.E.find(x => x.entity_type === 'company')!;
  assert.equal(nameKey('Orano S.A. (France)').split(' ')[0], 'orano'); assert.equal(nameKey('Acme Holdings, Inc.'), 'acme');
  const c = compare(having({ ...EMPTY, lists: [list([`${e.name}, Inc.`, 'Zzyzx Uranium', 'Passed Over Ltd']), { ...list(['ZZYZX Uranium Corp']), id: 'l2' }], verdicts: { 'Passed Over': { is: 'out', note: 'Closed.' } } }));
  assert.deepEqual(c.missing.map(x => [x.name, x.lists.length]), [['Zzyzx Uranium', 2]]); assert.equal(c.lists[0].have, 1); assert.equal(c.lists[0].out, 1);
});

test('a total counts what companies on file hold', () => {
  const e = m.E.find(x => x.entity_type === 'company')!;
  const [t] = totals(having({ ...EMPTY, totals: [{ step: 'stage_1', what: 'Output', unit: 't', year: '2025', world: 200, url: 'https://example.com', by: [{ name: e.name, value: 100 }, { name: 'Nobody Known', value: 50 }] }] }));
  assert.equal(t.pct, 50); assert.equal(t.missing[0].pct, 25); assert.equal(t.unnamed, 25);
});

test('every supply line that stops short is either explained or called a gap', () => {
  const all = lines(m); assert.ok(all.length);
  for (const l of all) {
    assert.ok(l.links.some(x => x.mark === 'own'), l.id); l.links.filter(x => x.mark === 'on').forEach(x => assert.ok(!x.who.includes(l.id)));
    const marks = l.links.map(x => x.mark); assert.equal(l.state, marks.includes('todo') ? 'open' : marks.includes('none') ? 'explained' : 'whole');
    assert.equal(l.stops.length > 0, l.state !== 'whole');
  }
});

test('a reason on file explains a break', () => {
  const open = lines(m).find(l => l.state === 'open' && l.stops.length)!, checked = Object.fromEntries(open.stops.map(s => [s.id, { at: '2026-12-23', none: { suppliers: 'Looked.', customers: 'Looked.', line: 'Looked.' } }]));
  const after = lines(having({ ...EMPTY, checked })).find(l => l.id === open.id)!;
  assert.equal(after.state, 'explained'); assert.ok(after.stops.every(s => s.why === 'Looked.'));
});

test('new readings add to old ones', () => {
  const a = merge({ ...EMPTY, checked: { x: { at: '2026-01-01', none: { customers: 'a' } } }, lists: [list(['A'])] }, { checked: { x: { at: '2026-02-01', none: { suppliers: 'b' } } }, lists: [list(['B'])] });
  assert.deepEqual(a.checked.x, { at: '2026-02-01', none: { customers: 'a', suppliers: 'b' }, na: {} }); assert.deepEqual(a.lists.map(l => l.names), [['B']]);
});

test('the gate refuses marks about something that is not in the data', () => { const d = sample(); d.picks = { ...d.picks, coverage: { ...EMPTY, checked: { not_there: { at: '2026-12-23' } } } }; assert.ok(problemsIn(config, d).some(p => p.includes('not_there'))); });

test('each day a couple of companies are searched for old deals, longest ago first', () => {
  const old = queries(ind, '2026-12-23').filter(q => q.key.startsWith('deals:')); assert.equal(old.length, 2); assert.ok(old.every(q => q.since < '2010'));
  const next = queries({ ...ind, inbox: { ...ind.inbox, cursors: Object.fromEntries(old.map(q => [q.key, '2026-12-23'])) } }, '2026-12-24').filter(q => q.key.startsWith('deals:'));
  assert.ok(next.every(q => !old.some(o => o.key === q.key)));
});
