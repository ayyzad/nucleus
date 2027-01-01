/** The research that is not about one industry: its file, what is refused, where it is kept, and what the pages read from it. */
import assert from 'node:assert/strict';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { loose, merged, parseDesk } from '@/lib/desk/check';
import { ahead, deskModel, finder, forVisitors, hostOf } from '@/lib/desk/model';
import { deskFiles, whole } from '@/lib/desk/store';
import { EMPTY, PARTS, linked, textOf, type Desk } from '@/lib/desk/types';
import { shelves } from '@/lib/explore/shelf';
import { ChangesetError } from '@/lib/updates/apply';
import { fileStore } from '@/lib/updates/store';

const raw = (): Desk => JSON.parse(readFileSync('sample/desk/research.json', 'utf8'));
const problems = (f: () => unknown) => { try { f(); } catch (e) { if (e instanceof ChangesetError) return e.problems.join('\n'); throw e; } return ''; };
const without = <K extends keyof Desk>(...keys: K[]) => Object.fromEntries(Object.entries(raw()).filter(([k]) => !keys.includes(k as K))) as Partial<Desk>;

test('the sample has every part, fits the format, and every id in it leads somewhere', () => {
  assert.deepEqual(Object.keys(parseDesk(raw())), [...PARTS]); assert.deepEqual(loose(merged(null, parseDesk(raw()))), []);
});

test('data packed before a part existed still opens: the missing part is empty', () => {
  for (const p of PARTS) { const d = whole(without(p)); assert.deepEqual(d[p], EMPTY[p]); assert.doesNotThrow(() => deskModel(d), p); }
  // the host keeps packed copies across publishes, so the site's own way of reading has to fill the gaps
  assert.match(readFileSync('lib/live.ts', 'utf8'), /deskAt = .*whole\(await kept\(/);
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
  assert.match(fit(x => { x.briefs[0].updates[0].facts.push('nothing'); }), /brief 2026-12-01: no fact called nothing/); assert.match(fit(x => { x.briefs[0].fresh[0].on.push('nobody'); }), /no item called nobody/); assert.match(fit(x => { x.briefs.push(x.briefs[0]); }), /briefs: 2026-12-01 is there twice/);
  assert.match(fit(x => { x.briefs[0].text![0].say = 'word '.repeat(500); }), /brief 2026-12-01: \d+ words, and 500 is the most/); assert.match(fit(x => { x.briefs[1].fresh = []; }), /nothing in it/); assert.match(fit(x => { delete x.briefs[0].text; }), /brief 2026-12-01: no text to read/);
  // words that lead on have to stand in the text, and what they lead to has to be there
  const lead = (l: object) => fit(x => { x.briefs[0].text![0].links = [l] as never; });
  assert.match(lead({ words: 'three new berths', to: 'nobody' }), /no item or fact called nobody/); assert.match(lead({ words: 'four new berths', to: 'f6' }), /no words "four new berths" under Ferries/); assert.match(lead({ words: 'June 2027' }), /leads to one place/); assert.match(lead({ words: 'June 2027', to: 'f6', url: 'https://example.com' }), /leads to one place/);
  assert.equal(lead({ words: 'June 2027', to: 'ferry_berths' }), ''); assert.match(format(x => { x.briefs[0].text[0].links = [{ words: 'June', url: 'javascript:alert(1)' }]; }), /links\/0\/url/); assert.match(fit(x => { x.briefs[0].text![0].reading = 'word '.repeat(500); }), /and 500 is the most/, 'a reading counts too');
  assert.deepEqual(linked('New berths open. New rules come.', [{ words: 'rules', to: 'b' }, { words: 'New', to: 'a' }, { words: 'New berths', to: 'c' }, { words: 'gone', to: 'd' }]).map(p => (typeof p === 'string' ? p : [p.to])), [['c'], ' open. New ', ['b'], ' come.']);
  // the first briefs had no text, and are read from their pieces of news
  assert.deepEqual(textOf(raw().briefs[1]).map(p => p.head), ['Two large bottlers moved to screw caps']);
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

test('the format has no place for what is said in someone else’s video', () => {
  for (const [k, v] of Object.entries({ said: [[0, 'Hello']], caption: 'Hello', code: 'x = 1', output: '1' })) { const x: any = raw(); x.videos[0][k] = v; assert.match(problems(() => parseDesk(x)), /videos\/0.*additional/, k); }
});

test('visitors get no links to pages that only their owner can open', () => {
  const d = raw(), shut = 'https://claude.ai/artifact/x', open = 'https://example.com/x';
  d.reports.push({ ...d.reports[0], url: shut }); d.studies[0].page = shut; d.studies[1].page = open; d.programs[0].pages = [{ title: 'Shut', url: shut }, { title: 'Open', url: open }]; d.facts[0].src = [{ url: shut }, { url: open }];
  const seen = forVisitors(d); assert.ok(JSON.stringify(d).includes('claude.ai')); assert.ok(!JSON.stringify(seen).includes('claude.ai'));
  assert.equal(seen.reports.length, d.reports.length - 1); assert.equal(seen.studies[1].page, open); assert.deepEqual(seen.programs[0].pages.map(p => p.title), ['Open']); assert.deepEqual(seen.facts[0].src, [{ url: open }]);
  assert.deepEqual(problems(() => parseDesk(seen)), ''); assert.ok(shelves(d).some(b => b.path === 'reports')); assert.ok(!shelves({ ...d, reports: [] }).some(b => b.path === 'reports'), 'no page in the Library that would be empty');
});

test('the pages find what belongs to a thing, and every date comes in order', () => {
  const m = deskModel(raw(), true), i = m.d.ideas.ideas.find(x => x.company)!;
  assert.ok(m.ideas.get(i.company!)!.some(x => x.id === i.id)); i.needs.forEach(n => assert.ok(m.ideas.get(n)!.some(x => x.id === i.id)));
  assert.deepEqual(m.dates.map(d => d.on), m.dates.map(d => d.on).sort()); assert.ok(m.dates.some(d => d.kind === 'idea' && d.idea === i.id));
  assert.ok(i.decide && !m.dates.some(d => d.on === i.decide && d.idea), 'the day to decide by is on no page');
  assert.ok(!m.dates.some(d => d.idea && m.idea.get(d.idea)!.verdict === 'rejected'), 'an idea that was turned down has no dates left');
  const at = { ...m, asOf: '2027-04-15' }; assert.deepEqual(['2027-04-14', '2027-04-15', '2027-04', '2027-03', '2027', '2026'].map(on => ahead(at, { on })), [false, true, true, false, true, false]);
  assert.ok(finder('COLD  ship')('Ships with cold holds')); assert.ok(!finder('cold rail')('Ships with cold holds')); assert.ok(finder(' ')('anything'));
  assert.equal(hostOf('https://www.example.com/a'), 'example.com'); assert.equal(hostOf('a book'), 'a book');
});
