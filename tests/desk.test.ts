/** The research that is not about one industry: its file, what is refused, where it is kept, and what the pages read from it. */
import assert from 'node:assert/strict';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { loose, merged, parseDesk } from '@/lib/desk/check';
import { ahead, deskModel, entOf, finder, hostOf, tieWords } from '@/lib/desk/model';
import { deskFiles } from '@/lib/desk/store';
import { EMPTY, PARTS, type Desk } from '@/lib/desk/types';
import { ChangesetError } from '@/lib/updates/apply';
import { deskNeedsPassword, isDesk } from '@/lib/updates/auth';
import { fileStore } from '@/lib/updates/store';

const raw = (): Desk => JSON.parse(readFileSync('sample/desk/research.json', 'utf8'));
const problems = (f: () => unknown) => { try { f(); } catch (e) { if (e instanceof ChangesetError) return e.problems.join('\n'); throw e; } return ''; };
const without = <K extends keyof Desk>(...keys: K[]) => Object.fromEntries(Object.entries(raw()).filter(([k]) => !keys.includes(k as K))) as Partial<Desk>;

test('the sample has every part, fits the format, and every id in it leads somewhere', () => {
  assert.deepEqual(Object.keys(parseDesk(raw())), [...PARTS]); assert.deepEqual(loose(merged(null, parseDesk(raw()))), []);
});

test('a file that does not fit is refused with reasons', () => {
  const format = (f: (x: any) => void) => { const x = raw(); f(x); return problems(() => parseDesk(x)); }, fit = (f: (x: Desk) => void) => { const x = raw(); f(x); return problems(() => merged(null, parseDesk(x))); };
  assert.match(format(x => { x.extra = 1; }), /additional/); assert.match(format(x => { x.ideas.ideas[0].verdict = 'buy'; }), /ideas\/0\/verdict/); assert.match(format(x => { x.facts[0].surprise = 1; }), /facts\/0/); assert.match(problems(() => parseDesk({})), /file/); assert.match(problems(() => parseDesk([])), /object/);
  // an address that runs code instead of opening a page never gets in
  assert.match(format(x => { x.calls[0].src[0].url = 'javascript:alert(1)'; }), /calls\/0\/src\/0\/url/); assert.match(format(x => { x.dates[0].src[0].url = 'http//broken'; }), /dates\/0\/src\/0\/url/);
  assert.equal(format(x => { x.dates[0].on = '2027-04'; }), '', 'a month is a date'); assert.match(format(x => { x.dates[0].on = 'spring'; }), /dates\/0\/on/);
  assert.match(fit(x => { x.ideas.ideas[0].for.push('nothing'); }), /idea .*: no fact called nothing/); assert.match(fit(x => { x.world.ties[0].to = 'nobody'; }), /no thing called nobody/); assert.match(fit(x => { x.world.ties[0].type = 'LIKES'; }), /no words for LIKES/);
  assert.match(fit(x => { x.calls[0].who = 'nobody'; }), /forecast .*: no thing called nobody/); assert.match(fit(x => { x.calls[0].checks[0].fact = 'nothing'; }), /no fact called nothing/); assert.match(fit(x => { x.calls[0].would.push({ idea: 'idea-none', how: 'helps' }); }), /no idea called idea-none/);
  assert.match(fit(x => { x.facts.push(x.facts[0]); }), /facts: .* is there twice/); assert.match(fit(x => { x.world.things.push({ ...x.world.things[0], id: x.ideas.ideas[0].id }); }), /things: .* is there twice/, 'an idea and a thing share one set of addresses');
  assert.match(problems(() => merged(null, without('about'))), /needs the part "about"/);
});

test('a part loaded alone is checked against what is already there, and the rest stays', () => {
  const now = merged(null, raw()), facts = [...now.facts, { ...now.facts[0], id: 'f-new' }], next = merged(now, { facts });
  assert.equal(next.facts.length, now.facts.length + 1); PARTS.filter(p => p !== 'facts').forEach(p => assert.equal(next[p], now[p]));
  assert.match(problems(() => merged(now, { facts: [] })), /no fact called/);
});

/** A folder the way a copy of this project looks: the samples, and nothing of its own yet. */
const folder = async (fn: (root: string) => Promise<void>) => { const root = mkdtempSync(join(tmpdir(), 'nucleus-desk-')); try { cpSync('sample', join(root, 'sample'), { recursive: true }); await fn(root); } finally { rmSync(root, { recursive: true }); } };

test('files: the sample shows until there is something of your own', () => folder(async root => {
  const store = deskFiles(root), first = await store.held();
  assert.equal(first?.sample, true); assert.equal((await store.read()).ideas.ideas.length, raw().ideas.ideas.length);
  // a first load stands on its own: nothing made up is mixed in
  await assert.rejects(store.load({ methods: [] }, ''), ChangesetError);
  const mine: Partial<Desk> = { about: { ...raw().about, lead: 'Mine' } };
  assert.deepEqual(await store.load(mine, ''), ['about']); assert.deepEqual(await store.load(mine, ''), [], 'the same again changes nothing');
  const now = await store.held(); assert.equal(now?.sample, false); assert.notEqual(now?.version, first?.version);
  assert.deepEqual(await store.read(), { ...EMPTY, ...mine });
  assert.equal((await fileStore(root).list())[0].sample, true, 'the industries keep their sample');
  await assert.rejects(deskFiles(root, true).load(mine, ''), /DATABASE_URL/);
}));

test('files: an industry of your own hides the made-up research', () => folder(async root => {
  mkdirSync(join(root, 'data')); writeFileSync(join(root, 'data', 'nuclear.json'), readFileSync('sample/nuclear.json'));
  assert.equal(await deskFiles(root).held(), null);
}));

test('your own research is behind the password, whatever PUBLIC_SITE says', () => {
  assert.deepEqual(['/research', '/research/', '/research/ideas/x', '/api/desk', '/researchers', '/nuclear/research', '/api/desktop', '/'].map(isDesk), [true, true, true, true, false, false, false, false]);
  const env = (x: object) => x as NodeJS.ProcessEnv, live = { NODE_ENV: 'production', DATABASE_URL: 'x' };
  assert.ok(deskNeedsPassword(env(live))); assert.ok(deskNeedsPassword(env({ ...live, PUBLIC_SITE: '1' }))); assert.ok(deskNeedsPassword(env({ ...live, PUBLIC_SITE: '1', APP_PASSWORD: 'correct horse battery' })));
  assert.ok(!deskNeedsPassword(env({ NODE_ENV: 'production' }))); assert.ok(!deskNeedsPassword(env({ NODE_ENV: 'development', DATABASE_URL: 'x' })));
});

test('the pages find what belongs to a thing, and every date comes in order', () => {
  const m = deskModel(raw(), true), i = m.d.ideas.ideas.find(x => x.company)!;
  assert.ok(m.ideas.get(i.company!)!.some(x => x.id === i.id)); i.needs.forEach(n => assert.ok(m.ideas.get(n)!.some(x => x.id === i.id)));
  assert.ok(m.edges.every(e => m.node.has(e.from) && m.node.has(e.to))); assert.equal(entOf(m, i.company!).kind, m.thing.get(i.company!)!.ticker ? 'listed' : 'private');
  const t = m.d.world.ties[0], v = m.d.world.verbs[t.type]; assert.equal(tieWords(m, t, t.from), v.say); assert.equal(tieWords(m, t, t.to), v.back);
  assert.deepEqual(m.dates.map(d => d.on), m.dates.map(d => d.on).sort()); assert.ok(m.dates.some(d => d.kind === 'decide' && d.idea === i.id));
  assert.ok(!m.dates.some(d => d.idea && m.idea.get(d.idea)!.verdict === 'rejected'), 'an idea that was turned down has no dates left');
  const at = { ...m, asOf: '2027-04-15' }; assert.deepEqual(['2027-04-14', '2027-04-15', '2027-04', '2027-03', '2027', '2026'].map(on => ahead(at, { on })), [false, true, true, false, true, false]);
  assert.ok(finder('COLD  ship')('Ships with cold holds')); assert.ok(!finder('cold rail')('Ships with cold holds')); assert.ok(finder(' ')('anything'));
  assert.equal(hostOf('https://www.example.com/a'), 'example.com'); assert.equal(hostOf('a book'), 'a book');
});
