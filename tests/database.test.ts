/**
 * The Postgres store against a real database. Skipped unless TEST_DATABASE_URL is set.
 * Everything happens in a schema of its own that is dropped at the end, so nothing else in that database is touched.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { connect, createServer, type AddressInfo, type Socket } from 'node:net';
import { after, before, test } from 'node:test';
import { Client } from 'pg';
import { researchLogin, webAddress } from '@/lib/desk/login';
import { deskTable, type DeskStore } from '@/lib/desk/store';
import type { Desk } from '@/lib/desk/types';
import { ChangesetError } from '@/lib/updates/apply';
import { parseChangeset } from '@/lib/updates/proposal';
import { closePools, pgStore, type Copy, type PgStore, type Shelf } from '@/lib/updates/pg';
import { migrate, migrations } from '@/lib/updates/migrate';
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
  const [{ at, ...held }] = await db.list(); assert.deepEqual(held, { industry: 'nuclear', version: '1', sample: false }); assert.ok(at);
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

/** The same database through a door that counts what comes out of it. Its address is new, so the store starts with no copy, like a fresh server. */
async function counted(fn: (at: string, out: () => number) => Promise<void>) {
  const to = new URL(url!), open = new Set<Socket>(); let out = 0;
  const door = createServer(c => { const s = connect(Number(to.port || 5432), to.hostname); open.add(c).add(s); c.pipe(s); s.on('data', b => { out += b.length; }).pipe(c); for (const x of [c, s]) x.on('error', () => {}).on('close', () => { c.destroy(); s.destroy(); }); });
  await new Promise<void>(r => door.listen(0, '127.0.0.1', r));
  const at = new URL(url!); at.hostname = '127.0.0.1'; at.port = String((door.address() as AddressInfo).port); at.searchParams.set('options', `-c search_path=${space}`);
  try { await fn(at.href, () => out); } finally { for (const s of open) s.destroy(); door.close(); }
}
const local = !skip && !/sslmode=(?!disable)/.test(url!);

test('the data leaves the database once, however many steps follow', { skip: !local }, () => counted(async (at, out) => {
  const one = pgStore(at), before = await file();
  await one.read(config); const whole = out();
  for (let i = 0; i < 10; i++) { await one.read(config); await save(one, config, { origin: 'ask', change: note(`Step ${i}`) }); }
  assert.ok(out() < whole * 1.5, `${out()} bytes for a whole read of ${whole}`);
  // what the copy says is what the database says, and changing what was read does not change the copy
  const d = await one.read(config); d.kb.entities.length = 0; const { version, ...mine } = await one.read(config);
  assert.deepEqual(await db.read(config), { version, ...mine }); assert.notEqual(before.version, version);
  // a save by someone else is seen
  await save(db, config, { origin: 'ask', change: note('Elsewhere') }); assert.deepEqual(await one.read(config), await db.read(config));
}));

test('a fresh server takes its copy from the shelf, and only for the version it asks for', { skip: !local }, async () => {
  const shelf = new Map<string, Promise<Copy>>(), put: string[] = [], keep: Shelf = (name, make) => { if (!shelf.has(name)) { put.push(name); shelf.set(name, make()); } return shelf.get(name)!; };
  let whole = 0;
  await counted(async (at, out) => { const a = pgStore(at, keep); await a.read(config); whole = out(); await save(a, config, { origin: 'ask', change: note('Shelved') }); await a.shelve('nuclear'); });
  assert.equal(put.length, 2, 'the version it found, and the one it saved');
  await counted(async (at, out) => {
    const b = pgStore(at, keep), [held] = await b.list(); assert.deepEqual(await b.at(config, held), await db.read(config)); assert.deepEqual(await b.read(config), await db.read(config));
    assert.ok(out() < whole / 4, `${out()} bytes`); assert.equal(put.length, 2);
    // a copy that is behind is not written over what is newer
    const old = await b.read(config); await save(db, config, { origin: 'ask', change: note('Newer') });
    await assert.rejects(b.write(config, old.version, { kb: old.kb }, 'late'), StaleError);
    await save(b, config, { origin: 'ask', change: note('After') }); assert.deepEqual(await b.read(config), await db.read(config));
  });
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
  assert.equal((await desk.load(all, 'First')).length, Object.keys(all).length); assert.deepEqual({ ...await desk.held(), at: '' }, { version: '1', at: '', sample: false }); assert.deepEqual(await desk.read(), all);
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

test('the login for a program reads and writes the research and nothing else', { skip }, async () => {
  const mine = new URL(url!), login = `${space}_writer`, tables = `${space}_tables`; mine.searchParams.set('options', `-c search_path=${space}`);
  await admin.query(`create schema ${tables}`); await admin.query(`create table ${tables}.companies (id text)`);
  try {
    const first = await researchLogin(mine.href, login, tables), second = await researchLogin(mine.href, login, tables);
    assert.notEqual(new URL(first).password, new URL(second).password, 'made again, it has a new password'); assert.ok(new URL(second).password.length > 40);
    const c = new Client({ connectionString: second.replace('sslmode=require', 'sslmode=verify-full') }); await c.connect();
    try {
      await c.query('begin'); await c.query('lock table desk in exclusive mode'); await c.query(`insert into desk (part, version, note, data) values ('about', 9999, 'x', '{}')`); await c.query('delete from desk where version = 9999'); await c.query('commit');
      await c.query(`insert into ${tables}.companies values ('a')`);
      await admin.query(`create table ${tables}.later (id text)`); await c.query(`select 1 from ${tables}.later`);
      for (const q of ['select 1 from entities', 'select 1 from settings', 'delete from sources', `update desk set note = 'x'`, 'truncate desk', 'drop table desk', 'create table more (a int)', `create table ${tables}.more (a int)`, `drop table ${tables}.companies`, `create role other`]) await assert.rejects(c.query(q), /denied|must be owner/, q);
    } finally { await c.end(); }
  } finally { await admin.query(`drop schema if exists ${tables} cascade`); await admin.query(`revoke all on ${space}.desk from ${login}`); await admin.query(`revoke all on schema ${space} from ${login}`); await admin.query(`drop role ${login}`); }
  assert.equal(webAddress('postgresql://a:b@ep-cool-sun-123-pooler.c-2.eu-central-1.aws.neon.tech/db?sslmode=require'), 'api.c-2.eu-central-1.aws.neon.tech');
});

test('migrations: each runs once, in order, all or nothing, and an edited one is refused', { skip }, async () => {
  const at = new URL(url!); at.searchParams.set('options', `-c search_path=${space}`);
  const a = { name: '0001_a.sql', text: 'create table one (id int); insert into one values (1);' }, b = { name: '0002_b.sql', text: 'alter table one add column more int;' };
  assert.deepEqual(await migrate(at.href, [a]), [a.name]); assert.deepEqual(await migrate(at.href, [a, b]), [b.name]); assert.deepEqual(await migrate(at.href, [a, b]), []);
  await assert.rejects(migrate(at.href, [{ ...a, text: `${a.text} ` }]), /edited/);
  await assert.rejects(migrate(at.href, [a, b, { name: '0003_c.sql', text: 'create table two (id int); select nothing from nowhere;' }]), /nowhere/);
  assert.equal((await admin.query(`select to_regclass('${space}.two') as t`)).rows[0].t, null);
  assert.deepEqual((await Promise.all([0, 1].map(() => migrate(at.href, [a, b, { name: '0003_c.sql', text: 'create table two (id int);' }])))).flat(), ['0003_c.sql']);
});

test('migrations: the real ones run on an empty database, and every table and column is there', { skip }, async () => {
  const name = `${space}_all`, at = new URL(url!); at.pathname = `/${name}`;
  await admin.query(`create database ${name}`);
  try {
    const all = await migrations(); assert.deepEqual(await migrate(at.href, all), all.map(m => m.name));
    const c = new Client({ connectionString: at.href }); await c.connect();
    try { assert.ok((await c.query(`select from_name, says, to_name from research.links_in_words`)).rows.length === 0); } finally { await c.end(); }
  } finally { await closePools(); await admin.query(`drop database ${name} with (force)`); }
});
