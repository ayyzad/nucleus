import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { AskClaude } from '@/lib/research/claude';
import { fold } from '@/lib/updates/checks';
import { auditSteps, keyOf, lacks, placings, type Judges } from '@/lib/updates/steps';
import { inboxOf } from '@/lib/updates/types';
import { config, ind } from './data';

const list = placings(ind), DAY = '2027-01-05';
const text = (x: unknown) => ({ content: [{ type: 'text', text: JSON.stringify(x) }], stop_reason: 'end_turn' }) as unknown as Awaited<ReturnType<AskClaude>>;
const said = (b: Parameters<AskClaude>[0]) => String(b.messages[0].content);
/** Answers as if everything were filed right, except the companies named. */
function judges(off: string[], wrong = true) {
  const seen: string[] = [], strong: string[] = [];
  const j: Judges = {
    small: async b => { seen.push(said(b)); return text({ entries: said(b).split('\n\n').map((c, i) => ({ n: i + 1, name: '', steps: off.some(o => c.includes(`. ${o}\n`)) ? [] : ind.kb.entities.filter(e => e.entity_type === 'stage').map(e => e.id) })) }); },
    strong: async b => { strong.push(said(b)); return text({ wrong, step: 'stage_1', why: 'It digs.' }); },
  };
  return { j, seen, strong };
}
const p0 = list.find(p => !lacks(ind, p))!;

test('every step a rule names exists, and every step says what it is', () => {
  const steps = new Set(ind.kb.entities.filter(e => e.entity_type === 'stage').map(e => e.id));
  assert.ok(list.length > 3); [...steps].forEach(s => assert.ok(config.steps?.[s]?.means, s));
});

test('the word rule needs no model and catches a fuel maker with no TRISO on file', async () => {
  const p = { ...p0, step: 'stage_5', key: keyOf(p0.entity.id, 'stage_5'), about: 'metal rods', said: '', entity: { ...p0.entity, name: 'Rodmaker', description: 'Makes metal fuel.', tags: ['metallic_fuel'] } };
  assert.ok(lacks(ind, p)); assert.ok(!lacks(ind, { ...p, about: 'TRISO line' }));
  assert.deepEqual((await auditSteps(ind, [p], DAY, null)).signals.map(s => s.id), [p.key]);
});

test('only what the small model doubts reaches the strong one, and only what that calls wrong is reported', async () => {
  const good = list.filter(p => !lacks(ind, p)), n = good.filter(p => p.entity.id === p0.entity.id).length;
  const a = judges([p0.entity.name]), r = await auditSteps(ind, good, DAY, a.j);
  assert.equal(a.strong.length, n); assert.equal(r.signals.length, n); assert.ok(r.signals.every(s => s.entity === p0.entity.id)); assert.equal(r.looked.size, good.length);
  assert.ok(a.seen.every(s => !s.includes('Filed under'))); // it must not be told
  assert.equal((await auditSteps(ind, good, DAY, judges([p0.entity.name], false).j)).signals.length, 0);
});

test('an entry the small model skips is doubted, not passed', async () => {
  const a = judges([]); a.j.small = async () => text({ entries: [] });
  assert.equal((await auditSteps(ind, [p0], DAY, a.j)).doubted.length, 1);
});

test('a report leaves the inbox once the company is moved', () => {
  const s = { id: p0.key, check: 'steps', entity: p0.entity.id, date: DAY, title: 't', detail: null, url: null }, box = inboxOf({ runs: [], cursors: {}, signals: [s] });
  assert.equal(fold(box, ind.kb, [], DAY).signals.length, 1);
  assert.equal(fold(box, { ...ind.kb, relationships: ind.kb.relationships.filter(r => !(r.from_id === p0.entity.id && r.type === 'OPERATES_AT')) }, [], DAY).signals.length, 0);
});
