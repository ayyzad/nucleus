/** The Postgres side of the store. Tables are in db/schema.sql. Works with any Postgres; Neon is what the README sets up. */
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { attachDatabasePool } from '@vercel/functions';
import { Pool, type PoolClient } from 'pg';
import type { Dataset, IndustryConfig } from '@/industries/types';
import { StaleError, type Snapshot, type Store } from './store';

/** Every list in the data has one table. `newest`: the list is kept newest first, so rows are numbered from its end and adding one moves none. */
const TABLES: { name: string; part: keyof Dataset; rows: (d: Dataset) => [id: string, row: unknown][]; newest?: boolean; undo?: boolean }[] = [
  { name: 'sources', part: 'kb', undo: true, rows: d => Object.entries(d.kb.sources) },
  { name: 'entities', part: 'kb', undo: true, rows: d => d.kb.entities.map(x => [x.id, x]) },
  { name: 'relationships', part: 'kb', undo: true, rows: d => d.kb.relationships.map(x => [x.id, x]) },
  { name: 'open_gaps', part: 'kb', undo: true, rows: d => d.kb.open_gaps.map(x => [x.id, x]) },
  { name: 'unverified_claims', part: 'kb', undo: true, rows: d => d.kb.unverified_claims.map(x => [x.id, x]) },
  { name: 'changes', part: 'log', undo: true, newest: true, rows: d => d.log.changes.map(x => [x.id, x]) },
  { name: 'analyses', part: 'log', undo: true, newest: true, rows: d => d.log.analyses.map(x => [x.id, x]) },
  { name: 'signals', part: 'inbox', newest: true, rows: d => d.inbox.signals.map(x => [x.id, x]) },
  { name: 'check_runs', part: 'inbox', rows: d => d.inbox.runs.map(x => [x.check, x]) },
  { name: 'pages', part: 'inbox', newest: true, rows: d => d.inbox.pages.map(x => [x.id, x]) },
  { name: 'held_changes', part: 'inbox', newest: true, rows: d => d.inbox.held.map(x => [x.id, x]) },
];
/** The parts of a dataset that are one value, not a list. They are columns of `datasets`. */
const headOf = ({ kb }: Pick<Dataset, 'kb'>) => { const { sources: _s, entities: _e, relationships: _r, unverified_claims: _u, open_gaps: _g, ...head } = kb; return head; };
const HEADS: Record<string, { part: keyof Dataset; undo?: boolean; of: (d: Dataset) => unknown }> = {
  head: { part: 'kb', undo: true, of: headOf }, picks: { part: 'picks', undo: true, of: d => d.picks }, cursors: { part: 'inbox', of: d => d.inbox.cursors },
};

interface Row { id: string; pos: number | null; text: string }
interface Edit { table: string; put: Row[]; gone: string[] }

/** What has to change in one table so it holds `want`, and the rows it then has. Rows keep their number unless the order itself changed. */
export function diff(have: Row[], want: [string, unknown][], newest = false): { put: Row[]; gone: string[]; now: Row[] } {
  const old = new Map(have.map(r => [r.id, r])), put: Row[] = [], now: Row[] = [], keep = new Set<string>();
  let last = -1;
  for (const [id, row] of newest ? [...want].reverse() : want) {
    const was = old.get(id), text = JSON.stringify(row), pos = was && was.pos! > last ? was.pos! : last + 1;
    keep.add(id); last = pos;
    if (was && was.text === text && was.pos === pos) now.push(was); else { const r = { id, pos, text }; put.push(r); now.push(r); }
  }
  return { put, gone: have.filter(r => !keep.has(r.id)).map(r => r.id), now };
}

/**
 * One industry's data as this server last saw it, row by row as the text that is stored. A database on a free plan only
 * lets so much out in a month, and a research run looks at the data at every step, so the whole of it is fetched once.
 * After that a read only asks for the version, and a save works out what changed from the copy.
 */
export interface Copy { version: string; at: string; heads: Record<string, string>; rows: Record<string, Row[]> }
/** A second place to keep a copy, for servers that come and go. It gets the copy's name and what to do when it has none. */
export type Shelf = (name: string, make: () => Promise<Copy>) => Promise<Copy>;
const copies = new Map<string, Copy>(), busy = new Map<string, Promise<unknown>>();
/** Version and time together: a database that was put back to an earlier day counts its versions from there again. */
export const stampOf = (c: { version: string; at?: string }) => `${c.version}@${c.at ?? ''}`;
/** Read out anew each time, so nobody can change the copy by changing what they were given. */
function dataOf(c: Copy): Snapshot {
  const list = (t: typeof TABLES[number]) => { const x = JSON.parse(`[${c.rows[t.name].map(r => r.text).join()}]`); return t.newest ? x.reverse() : x; };
  const r = Object.fromEntries(TABLES.map(t => [t.name, list(t)])), { $schema, meta, ...rest } = JSON.parse(c.heads.head);
  return {
    version: c.version, picks: JSON.parse(c.heads.picks),
    kb: { $schema, meta, ...rest, sources: Object.fromEntries(r.sources.map((s: { id: string }) => [s.id, s])), entities: r.entities, relationships: r.relationships, unverified_claims: r.unverified_claims, open_gaps: r.open_gaps },
    log: { changes: r.changes, analyses: r.analyses }, inbox: { runs: r.check_runs, cursors: JSON.parse(c.heads.cursors), signals: r.signals, pages: r.pages, held: r.held_changes },
  };
}

const pools = new Map<string, Pool>();
function poolFor(url: string): Pool {
  let p = pools.get(url);
  if (!p) {
    // the driver already checks the certificate for these modes; saying so keeps it that way in its next version
    const connectionString = url.replace(/([?&]sslmode=)(prefer|require|verify-ca)\b/, '$1verify-full');
    p = new Pool({ connectionString, max: 5, idleTimeoutMillis: 5_000, connectionTimeoutMillis: 15_000 });
    p.on('error', e => console.error(`Database connection closed: ${e.message}`)); // an idle one, when the database goes to sleep; the next query opens another
    attachDatabasePool(p);
    pools.set(url, p);
  }
  return p;
}
export const closePools = async () => { await Promise.all([...pools.values()].map(p => p.end())); pools.clear(); };
const noTables = (e: unknown) => (e as { code?: string }).code === '42P01';

export interface PgStore extends Store {
  where: 'database';
  /** The data at a version `list` named, without asking the database when a copy is at hand. */
  at: (ind: IndustryConfig, held: { version: string; at?: string }) => Promise<Snapshot>;
  /** Puts this server's copy on the shelf, so that the next server need not fetch it. */
  shelve: (industry: string) => Promise<void>;
  /** Creates the tables. Leaves the ones that exist alone. */
  setup: () => Promise<void>;
  /** The saves that can be taken back, newest first. */
  history: (industry: string, limit?: number) => Promise<{ version: string; at: Date; reason: string; rows: number }[]>;
  /** Puts back what every save after `version` touched. This is a save too, so it can itself be taken back. */
  restore: (industry: string, version: string) => Promise<number>;
}

/** Everything in it lands or nothing does. */
const txOn = (pool: Pool) => async <T>(fn: (c: PoolClient) => Promise<T>): Promise<T> => {
  const c = await pool.connect();
  let broken: Error | undefined;
  try { await c.query('begin'); const out = await fn(c); await c.query('commit'); return out; }
  catch (e) { await c.query('rollback').catch(x => { broken = x; }); throw e; }
  finally { c.release(broken); }
};
// one transaction, and one at a time: two servers starting together would otherwise trip over each other
const makeTables = async (pool: Pool) => { await pool.query(`select pg_advisory_xact_lock(7271); ${await readFile(join(process.cwd(), 'db', 'schema.sql'), 'utf8')}`); };

type Ask = <R>(text: string, values?: unknown[]) => Promise<R[]>;
/** Plain questions to the same database, for what is not an industry's data. `quiet` answers null while its table is not there. */
export function sql(url: string): { query: Ask; quiet: <R>(text: string) => Promise<R[] | null>; tx: <T>(fn: (q: Ask) => Promise<T>) => Promise<T>; setup: () => Promise<void> } {
  const pool = poolFor(url), query: Ask = async (text, values) => (await pool.query(text, values)).rows;
  return {
    query, setup: () => makeTables(pool),
    quiet: <R>(text: string) => query<R>(text).catch(e => { if (noTables(e)) return null; throw e; }),
    tx: fn => txOn(pool)(c => fn(async (text, values) => (await c.query(text, values)).rows)),
  };
}

export function pgStore(url: string, shelf?: Shelf): PgStore {
  const pool = poolFor(url), tx = txOn(pool), key = (industry: string) => `${url} ${industry}`;
  const have = async (c: PoolClient, table: string, industry: string): Promise<Row[]> =>
    (await c.query(`select id, pos, data::text as text from ${table} where industry = $1`, [industry])).rows;

  /** Writes one table's edits. With a version, first notes what each row said before. Table names come from this file, never from outside. */
  const edit = async (c: PoolClient, industry: string, e: Edit, note?: { version: string; reason: string }) => {
    const ids = [...e.put.map(r => r.id), ...e.gone];
    if (!ids.length) return;
    if (note) await c.query(`insert into history (industry, version, tbl, id, reason, pos, before) select $1, $2, $3, x.id, $4, t.pos, t.data from unnest($5::text[]) x(id) left join ${e.table} t on t.industry = $1 and t.id = x.id`, [industry, note.version, e.table, note.reason, ids]);
    if (e.gone.length) await c.query(`delete from ${e.table} where industry = $1 and id = any($2)`, [industry, e.gone]);
    if (e.put.length) await c.query(`insert into ${e.table} (industry, id, pos, data) select $1, x.id, x.pos, x.data::json from unnest($2::text[], $3::int[], $4::text[]) x(id, pos, data) on conflict (industry, id) do update set pos = excluded.pos, data = excluded.data`, [industry, e.put.map(r => r.id), e.put.map(r => r.pos), e.put.map(r => r.text)]);
  };
  const editHead = async (c: PoolClient, industry: string, col: string, text: string, note?: { version: string; reason: string }) => {
    if (note) await c.query(`insert into history (industry, version, tbl, id, reason, before) select industry, $2, 'datasets', $3, $4, ${col} from datasets where industry = $1`, [industry, note.version, col, note.reason]);
    await c.query(`update datasets set ${col} = $2::json where industry = $1`, [industry, text]);
  };
  /** Takes the industry's row for this save. Anyone else who read the same version now fails instead of overwriting. */
  const claim = async (c: PoolClient, industry: string, base?: string, at?: string): Promise<{ version: string; at: string }> => {
    const r = await c.query(`update datasets set version = version + 1, updated_at = now() where industry = $1 and ($2::bigint is null or version = $2) and ($3::text is null or updated_at::text = $3) returning version, updated_at::text as at`, [industry, base ?? null, at ?? null]);
    if (!r.rowCount) throw new StaleError('The data changed while this was being saved.');
    return r.rows[0];
  };
  /** Everything there is, in one statement, so all of it is from the same moment. */
  const fetchAll = async (industry: string): Promise<Copy> => {
    const lists = TABLES.map(t => `(select coalesce(json_agg(json_build_array(id, pos, data) order by pos, id), '[]') from ${t.name} where industry = d.industry) as ${t.name}`).join(', ');
    const ask = () => pool.query(`select version, updated_at::text as at, head, picks, cursors, ${lists} from datasets d where industry = $1`, [industry]);
    // a database from an earlier version of the code lacks the newer tables, so add them and ask again
    const { rows: [r] } = await ask().catch(async e => { if (!noTables(e)) throw e; await store.setup(); return ask(); });
    if (!r) throw new Error(`The database has no data for ${industry}.`);
    return { version: r.version, at: r.at, heads: Object.fromEntries(Object.keys(HEADS).map(k => [k, JSON.stringify(r[k])])), rows: Object.fromEntries(TABLES.map(t => [t.name, r[t.name].map(([id, pos, data]: [string, number, unknown]): Row => ({ id, pos, text: JSON.stringify(data) }))])) };
  };
  /** One at a time for each industry: several asking at once fetch it once, and a read never overtakes a save that is just landing. */
  const alone = async <T>(k: string, fn: () => Promise<T>): Promise<T> => {
    const p = (busy.get(k) ?? Promise.resolve()).then(fn, fn); busy.set(k, p);
    try { return await p; } finally { if (busy.get(k) === p) busy.delete(k); }
  };
  const fetched = (industry: string, want: { version: string; at?: string }) => (shelf ? shelf(`${industry} ${stampOf(want)}`, () => fetchAll(industry)) : fetchAll(industry));
  const current = async (industry: string): Promise<Copy> => {
    const k = key(industry);
    for (;;) {
      const before = copies.get(k), { rows: [r] } = await pool.query('select version, updated_at::text as at from datasets where industry = $1', [industry]), had = copies.get(k), other = busy.get(k);
      if (!r) throw new Error(`The database has no data for ${industry}.`);
      if (had && stampOf(had) === stampOf(r)) return had;
      // one of this server's own saves came in between, so ask again rather than fetch it all
      if (other || had !== before) { await other?.catch(() => {}); continue; }
      return alone(k, async () => { const got = await fetched(industry, r); copies.set(k, got); return got; });
    }
  };

  const store: PgStore = {
    where: 'database',
    blocked: async () => null,
    setup: () => makeTables(pool),
    async list() {
      try { return (await pool.query('select industry, version, updated_at::text as at from datasets order by industry')).rows.map(r => ({ ...r, sample: false })); }
      catch (e) { if (noTables(e)) return []; throw e; }
    },
    read: async ind => dataOf(await current(ind.slug)),
    async at(ind, held) {
      const k = key(ind.slug), mine = () => { const c = copies.get(k); return c && stampOf(c) === stampOf(held) ? c : null; };
      return dataOf(mine() ?? await alone(k, async () => { const got = mine() ?? await fetched(ind.slug, held); if (!copies.has(k)) copies.set(k, got); return got; }));
    },
    async shelve(industry) { const c = copies.get(key(industry)); if (shelf && c) await shelf(`${industry} ${stampOf(c)}`, async () => c); },
    write: (ind, base, change, reason) => alone(key(ind.slug), async () => {
      const k = key(ind.slug), had = copies.get(k), mine = had?.version === base ? had : undefined, d = change as Dataset, next = mine && { ...mine, heads: { ...mine.heads }, rows: { ...mine.rows } };
      const done = await tx(async c => {
        const now = await claim(c, ind.slug, base, mine?.at), note = { version: now.version, reason };
        for (const [col, h] of Object.entries(HEADS)) if (change[h.part]) {
          const text = JSON.stringify(h.of(d)), was = mine ? mine.heads[col] : (await c.query(`select ${col}::text as text from datasets where industry = $1`, [ind.slug])).rows[0].text;
          if (was !== text) await editHead(c, ind.slug, col, text, h.undo ? note : undefined);
          if (next) next.heads[col] = text;
        }
        for (const t of TABLES) if (change[t.part]) {
          const e = diff(mine ? mine.rows[t.name] : await have(c, t.name, ind.slug), t.rows(d), t.newest);
          await edit(c, ind.slug, { table: t.name, ...e }, t.undo ? note : undefined);
          if (next) next.rows[t.name] = e.now;
        }
        return now;
      });
      if (next) copies.set(k, { ...next, ...done });
    }),
    async create(ind, data) {
      await store.setup();
      copies.delete(key(ind.slug));
      await tx(async c => {
        const r = await c.query('insert into datasets (industry, head, picks, cursors) values ($1, $2, $3, $4) on conflict do nothing', [ind.slug, ...['head', 'picks', 'cursors'].map(k => JSON.stringify(HEADS[k].of(data)))]);
        if (!r.rowCount) throw new Error(`There is data for ${ind.slug} already.`);
        for (const t of TABLES) await edit(c, ind.slug, { table: t.name, ...diff([], t.rows(data), t.newest) });
      });
    },
    async history(industry, limit = 20) {
      return (await pool.query('select version, min(at) as at, min(reason) as reason, count(*)::int as rows from history where industry = $1 group by version order by version desc limit $2', [industry, limit])).rows;
    },
    restore: (industry, to) => tx(async c => {
      copies.delete(key(industry));
      const { version } = await claim(c, industry), note = { version, reason: `Undo: back to version ${to}` };
      // the first note after that version says what a row held at that version
      const { rows } = await c.query('select distinct on (tbl, id) tbl, id, pos, before::text as text from history where industry = $1 and version > $2 order by tbl, id, version', [industry, to]);
      for (const r of rows.filter(x => x.tbl === 'datasets')) if (r.id in HEADS) await editHead(c, industry, r.id, r.text, note);
      for (const t of TABLES) {
        const mine = rows.filter(x => x.tbl === t.name);
        await edit(c, industry, { table: t.name, put: mine.filter(r => r.text !== null), gone: mine.filter(r => r.text === null).map(r => r.id) }, note);
      }
      return rows.length;
    }),
    async setting(key) { try { return (await pool.query('select value from settings where key = $1', [key])).rows[0]?.value ?? null; } catch (e) { if (noTables(e)) return null; throw e; } },
    async setSetting(key, value) { await store.setup(); await pool.query('insert into settings values ($1, $2) on conflict (key) do update set value = excluded.value', [key, JSON.stringify(value)]); },
  };
  return store;
}
