import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { AskClaude } from '@/lib/research/claude';
import { draft, Spend } from '@/lib/research/claude';
import { research } from '@/lib/research/run';
import { queries } from '@/lib/research/search';
import { runChecks } from '@/lib/updates/checks';
import { findGaps, gapId } from '@/lib/updates/gaps';
import { memoryStore } from '@/lib/updates/store';
import { config, ind, sample } from './data';

const TODAY = '2026-12-22', ID = 'larchmoor', NAME = ind.kb.entities.find(e => e.id === ID)!.name;
/** Finds the same gap in Larchmoor every time, and says of each gap whether it was on file after all. */
const model = (o: { worth?: 'high' | 'low'; known?: boolean; seen?: string[] } = {}): AskClaude => async body => {
  const text = body.messages[0].content as string, json = (x: unknown) => ({ stop_reason: 'end_turn' as const, content: [{ type: 'text', text: JSON.stringify(x), citations: null }] as never });
  o.seen?.push(text);
  if (text.startsWith('<gap')) return json({ gaps: [...text.matchAll(/<gap n="(\d+)">/g)].map(m => ({ n: Number(m[1]), on_file: !!o.known })) });
  return json({ companies: [...text.matchAll(/<company n="(\d+)">\n([\s\S]*?)<\/company>/g)].map(m => ({ n: Number(m[1]), gap: m[2].includes(`"${NAME}"`) && m[2].split('\n')[0].includes(ID) ? { topic: 'license', missing: 'whether the license was granted.', why: 'It decides the date.', search: `${NAME} license decision`, worth: o.worth ?? 'high' } : null })) });
};
const judges = (o: Parameters<typeof model>[0] = {}) => ({ small: model(o), strong: model(o) });

test('gaps: one is a question with a search, never a fact', async () => {
  const r = await findGaps(ind, () => true, TODAY, judges());
  assert.deepEqual(r.signals, [{ id: gapId(ID, 'license'), entity: ID, date: TODAY, title: 'Not on file: whether the license was granted', detail: 'It decides the date.', url: null, search: `${NAME} license decision` }]);
});
test('gaps: small ones, ones on file with someone else and ones just searched for are left out', async () => {
  assert.deepEqual((await findGaps(ind, () => true, TODAY, judges({ worth: 'low' }))).signals, []);
  const known = await findGaps(ind, () => true, TODAY, judges({ known: true }));
  assert.deepEqual(known.signals, []); assert.equal(known.known.length, 1);
  const after = (at: string) => ({ ...ind, inbox: { ...ind.inbox, cursors: { [`gap:${gapId(ID, 'license')}`]: at } } });
  assert.deepEqual((await findGaps(after('2026-12-01'), () => true, TODAY, judges())).signals, []);
  assert.equal((await findGaps(after('2026-06-01'), () => true, TODAY, judges())).signals.length, 1);
});
test('gaps: the check hands its question over, and the lookup searches for that and nothing else', async () => {
  const [out] = await runChecks(ind, { now: `${TODAY}T10:50:00.000Z`, only: ['gaps'], all: true, judges: judges() });
  assert.equal(out.signals.length, 1); assert.match(out.run.note!, /found 1 gap/);
  const data = sample(), store = memoryStore({ ...data, inbox: { ...data.inbox, pages: [], signals: out.signals } }), asked: string[] = [], told: string[] = [];
  const ask: AskClaude = async b => {
    const text = JSON.stringify(b), last = (x: object) => ({ stop_reason: 'end_turn' as const, content: [{ type: 'text', text: JSON.stringify(x), citations: null }] as never }); told.push(text);
    return last(text.includes('You choose') ? { stories: [{ best: 0, others: [], what: 'The decision', value: 'high' }] } : {});
  };
  const run = () => research(store, config, { search: async q => { asked.push(q.text); return [{ url: 'https://example.com/decision', title: 'The decision', date: null, excerpt: 'Granted.' }]; }, open: async () => ({ text: 'The license was granted.', title: 'The decision', date: null, via: 'direct' }), ask, spend: new Spend() }, { cents: 100, gaps: true });
  const r = await run();
  assert.equal(asked.at(-1), `${NAME} license decision`); assert.ok(asked.slice(0, -1).every(q => /named (supplier|customer)/.test(q))); assert.equal(r.pages.length, 1);
  assert.equal(told.filter(t => t.includes('<questions>') && t.includes('whether the license was granted')).length, 2, 'both who chooses pages and who reads them know the question');
  const { inbox } = await store.read(config);
  assert.equal(inbox.signals.filter(s => s.check === 'gaps').length, 0); assert.ok(inbox.cursors[`gap:${gapId(ID, 'license')}`]); assert.ok(inbox.runs.some(x => x.check === 'lookup')); assert.ok(!inbox.runs.some(x => x.check === 'research' && x.at > TODAY));
  await run(); assert.equal(asked.filter(q => q.endsWith('license decision')).length, 1, 'a question is asked once'); assert.equal(new Set(asked).size, asked.length, 'and so is a hole in a supply line');
});
test('gaps: the day’s news does not search for them', () => {
  assert.ok(!queries({ ...ind, inbox: { ...ind.inbox, signals: [{ id: gapId(ID, 'license'), check: 'gaps', entity: ID, date: TODAY, title: 't', detail: null, url: null, search: 's' }] } }, TODAY).some(q => q.key.startsWith('gap:')));
});
test('gaps: a second reading is told what the first one found', async () => {
  const seen: string[] = [], ask: AskClaude = async b => { seen.push(JSON.stringify(b.messages[0].content)); return { stop_reason: 'end_turn', content: [{ type: 'text', text: 'Nothing.', citations: null }] as never }; };
  const at = { url: 'https://example.com/a', title: 'a' }, page = { text: 'Some words.', title: 'a', date: null, via: 'direct' as const };
  await draft(ask, ind, at, page, TODAY, 'ref', () => []);
  await draft(ask, ind, at, page, TODAY, 'ref', () => [], ['Larchmoor raised $120 million']);
  assert.doesNotMatch(seen[0], /first reader/); assert.match(seen[1], /first reader[\s\S]*raised \$120 million/);
});
