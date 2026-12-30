/**
 * The Postgres store against a real database. Skipped unless TEST_DATABASE_URL is set.
 * Everything happens in a schema of its own that is dropped at the end, so nothing else in that database is touched.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, test } from 'node:test';
import { Client } from 'pg';
import { deskTable, type DeskStore } from '@/lib/desk/store';
import type { Desk } from '@/lib/desk/types';
import { ChangesetError } from '@/lib/updates/apply';
import { parseChangeset } from '@/lib/updates/proposal';
import { closePools, pgStore, type PgStore } from '@/lib/updates/pg';
import { save } from '@/lib/updates/save';
import { asFile, StaleError } from '@/lib/updates/store';
import { config, sample } from './data';

const url = process.env.TEST_DATABASE_URL, skip = !url, space = `nucleus_test_${process.pid}`;
let admin: Client, db: PgStore, desk: DeskStore;
const file = async () => { const { version, ...d } = await db.read(config); return { version, text: asFile('nuclear', d) }; };
const note = (to: string, id = 'elmhollow') => parseChangeset({ title: `Note: ${to}`, note: '', sources: [{ ref: 's1', url: `https://example.com/${encodeURIComponent(to)}`, title: 'Page', publisher: 'Example', published_date: '2027-01-04', source_type: 'press_release', quote: 'words that are on the page' }], fields: [{ entity: id, field: 'status.status_note', to, sources: ['s1'] }] });

before(async () => {
  if (skip) return;
  admin = new Client({ connectionString: url!.replace('sslmode=require', 'sslmode=verify-full') }); await admin.connect(); await admin.query(`create schema ${space}`);
  const at = new URL(url!); at.searchParams.set('options', `-c search_path=${space}`); db = pgStore(at.href); desk = deskTable(at.href);
});
after(async () => { if (skip) return; await closePools(); await admin.query(`drop schema ${space} cascade`); await admin.end(); });

test('an empty database has nothing in it, and what goes in comes out the same', { skip }, async () => {
  assert.deepEqual(await db.list(), []); assert.equal(await db.setting('analyst'), null);
  await db.create(config, sample());
  assert.deepEqual(await db.list(), [{ industry: 'nuclear', version: '1', sample: false }]);
  assert.equal((await file()).text, asFile('nuclear', sample()));
  await assert.rejects(db.create(config, sample()), /already/);
  await db.setSetting('analyst', { a: 1 }); await db.setSetting('analyst', { a: 2 }); assert.deepEqual(await db.setting('analyst'), { a: 2 });
});

test('a save that read old data is turned away, and half a save never lands', { skip }, async () => {
  const old = await db.read(config);
  await save(db, config, { origin: 'ask', change: note('First') });
  const now = await file();
  await assert.rejects(db.write(config, old.version, { kb: old.kb }, 'late'), StaleError);
  const { version, ...d } = await db.read(config); d.kb.relationships.push({ ...d.kb.relationships[0], id: 'r_bad', to_id: 'nobody' });
  await assert.rejects(db.write(config, version, d, 'broken'), /foreign key/);
  assert.deepEqual(await file(), now);
});

test('saves at the same moment all land', { skip }, async () => {
  const at = (await db.read(config)).log.changes.length, ids = ['elmhollow', 'cedarfen', 'birchwick', 'aldermoss', 'pinelark', 'oakumber'];
  await Promise.all(ids.map((id, i) => save(db, config, { origin: 'ask', change: note(`Note ${i}`, id) })));
  const d = await db.read(config);
  assert.equal(d.log.changes.length, at + ids.length); assert.equal(new Set(d.log.changes.map(c => c.id)).size, d.log.changes.length);
  ids.forEach((id, i) => assert.equal(d.kb.entities.find(e => e.id === id)!.status.status_note, `Note ${i}`));
});

test('undo takes back one save or several, and can itself be undone', { skip }, async () => {
  const a = await file(), picks = { ...(await db.read(config)).picks, shortNames: {} };
  await save(db, config, { origin: 'ask', change: note('Second') }); const b = await file();
  const cs = note('Third'); cs.fields = []; cs.removals = [{ link: 'r001', why: 'Not on the page', sources: ['s1'] }];
  await save(db, config, { origin: 'ask', change: cs }); const c = await file();
  await db.write(config, c.version, { picks }, 'Picks'); const e = await file();
  assert.equal((await db.history('nuclear'))[0].reason, 'Picks');
  await db.restore('nuclear', c.version); assert.equal((await file()).text, c.text);
  await db.restore('nuclear', a.version); assert.equal((await file()).text, a.text);
  await db.restore('nuclear', b.version); assert.equal((await file()).text, b.text);
  await db.restore('nuclear', e.version); assert.equal((await file()).text, e.text);
});

test('research: loaded whole or in parts, never half, and the last load can be taken back', { skip }, async () => {
  const all: Desk = JSON.parse(readFileSync('sample/desk/research.json', 'utf8')), lead = (text: string) => ({ about: { ...all.about, lead: text } });
  assert.equal(await desk.held(), null); assert.deepEqual(await desk.past(), []); assert.equal(await desk.undo(), null);
  await assert.rejects(desk.load({ facts: all.facts }, 'too early'), ChangesetError); assert.equal(await desk.held(), null);
  assert.equal((await desk.load(all, 'First')).length, Object.keys(all).length); assert.deepEqual(await desk.held(), { version: '1', sample: false }); assert.deepEqual(await desk.read(), all);
  assert.deepEqual(await desk.load(all, 'The same'), []); assert.equal((await desk.held())!.version, '1', 'the same again is not a new version');
  assert.deepEqual(await desk.load({ ...lead('Second'), facts: all.facts }, 'Only what differs'), ['about']); assert.deepEqual(await desk.read(), { ...all, ...lead('Second') });
  await assert.rejects(desk.load({ facts: [] }, 'broken'), ChangesetError); assert.equal((await desk.held())!.version, '2');
  assert.deepEqual((await desk.past()).map(l => [l.version, l.note, l.parts.length]), [['2', 'Only what differs', 1], ['1', 'First', Object.keys(all).length]]);
  assert.equal((await desk.undo())!.note, 'Only what differs'); assert.deepEqual(await desk.read(), all);
  await Promise.all(['a', 'b', 'c'].map(x => desk.load(lead(x), x))); assert.equal((await desk.held())!.version, '4'); assert.equal((await desk.past()).length, 4);
});

test('research: old loads go, but never the only copy of a part', { skip }, async () => {
  const all = await desk.read();
  for (let i = 0; i < 32; i++) await desk.load({ about: { ...all.about, lead: `Load ${i}` } }, `Load ${i}`);
  const { rows } = await admin.query<{ part: string; n: number }>(`select part, count(*)::int as n from ${space}.desk group by part`);
  assert.equal(rows.find(r => r.part === 'about')!.n, 30); assert.ok(rows.filter(r => r.part !== 'about').every(r => r.n === 1)); assert.deepEqual(await desk.read(), { ...all, about: { ...all.about, lead: 'Load 31' } });
});
