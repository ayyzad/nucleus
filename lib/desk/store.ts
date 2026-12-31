/**
 * Where the research lives: the table `desk`, or without a database data/desk/research.json, or the made-up sample.
 * Kept apart from the industries, because it is loaded whole and never edited on the site.
 */
import { mkdir, readdir, readFile, rename, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { sql } from '@/lib/updates/pg';
import { merged } from './check';
import { EMPTY, PARTS, type Desk, type Part } from './types';

export interface Kept { version: string; /** When it was loaded, where the store knows. */ at?: string; /** Made-up data that ships with the code. */ sample: boolean }
export interface Load { version: string; at: Date; note: string; parts: string[] }
export interface DeskStore {
  /** Null when no research has been loaded. Cheap, so every page can ask whether what it holds is current. */
  held: () => Promise<Kept | null>;
  read: () => Promise<Desk>;
  /** Puts in the parts given and leaves the rest. Says which of them were different. */
  load: (change: Partial<Desk>, note: string) => Promise<Part[]>;
  /** The latest loads, newest first. Files keep none. */
  past: () => Promise<Load[]>;
  /** Takes back the last load. */
  undo: () => Promise<Load | null>;
}
const FILE = 'research.json';
interface Row { part: Part; version: string; data: unknown }
export const whole = (d: Partial<Desk>): Desk => ({ ...EMPTY, ...d });
const differs = (now: Desk | null, change: Partial<Desk>) => PARTS.filter(p => change[p] !== undefined && JSON.stringify(change[p]) !== JSON.stringify(now?.[p]));

export function deskFiles(root = process.cwd(), deployed = false): DeskStore {
  const at = (...p: string[]) => join(/*turbopackIgnore: true*/ root, ...p), own = at('data', 'desk', FILE), made = at('sample', 'desk', FILE);
  const seen = (f: string) => stat(f).then(s => `${s.mtimeMs}:${s.size}`, () => null);
  const industries = async () => (await readdir(at('data')).catch(() => [])).some(f => f.endsWith('.json'));
  const store: DeskStore = {
    // data of your own hides the sample, for the industries as much as for this
    async held() {
      const mine = await seen(own), v = mine ?? (await industries() ? null : await seen(made));
      return v ? { version: v, sample: !mine } : null;
    },
    async read() { return whole(JSON.parse(await readFile((await seen(own)) ? own : made, 'utf8'))); },
    async load(change) {
      if (deployed) throw new Error('Connect a database and set DATABASE_URL. Files on a deployed site do not last.');
      const now = (await seen(own)) ? await store.read() : null, next = merged(now, change), parts = differs(now, change);
      await mkdir(at('data', 'desk'), { recursive: true }); await writeFile(`${own}.part`, `${JSON.stringify(next)}\n`); await rename(`${own}.part`, own);
      return parts;
    },
    past: async () => [], undo: async () => null,
  };
  return store;
}

/** How many loads are kept. Older ones go, except the row that still holds the newest copy of a part. */
const KEEP = 30;
export function deskTable(url: string): DeskStore {
  const db = sql(url), newest = 'select distinct on (part) part, version, data from desk order by part, version desc';
  const store: DeskStore = {
    // with the time, because a load that was taken back gives its number to the next one
    async held() { const v = await db.quiet<{ version: string; at: string }>('select version, at::text as at from desk order by version desc limit 1'); return v?.[0] ? { ...v[0], sample: false } : null; },
    async read() { return whole(Object.fromEntries((await db.query<Row>(newest)).map(r => [r.part, r.data]))); },
    load: async (change, note) => {
      await db.setup();
      return db.tx(async q => {
        await q('lock table desk in exclusive mode');
        const rows = await q<Row>(newest), now = rows.length ? whole(Object.fromEntries(rows.map(r => [r.part, r.data]))) : null, next = merged(now, change), parts = differs(now, change);
        if (!parts.length) return parts;
        const v = String(rows.reduce((m, r) => (BigInt(r.version) > m ? BigInt(r.version) : m), 0n) + 1n);
        for (const p of parts) await q('insert into desk (part, version, note, data) values ($1, $2, $3, $4)', [p, v, note.slice(0, 200), JSON.stringify(next[p])]);
        await q('delete from desk d where version <= $1::bigint - $2 and exists (select 1 from desk n where n.part = d.part and n.version > d.version)', [v, KEEP]);
        return parts;
      });
    },
    async past() { return (await db.quiet<Load>('select version, min(at) as at, min(note) as note, array_agg(part order by part) as parts from desk group by version order by version desc limit 12')) ?? []; },
    undo: () => db.tx(async q => {
      await q('lock table desk in exclusive mode');
      const rows = await q<Row & { at: Date; note: string }>('delete from desk where version = (select max(version) from desk) returning part, version, at, note');
      return rows.length ? { version: rows[0].version, at: rows[0].at, note: rows[0].note, parts: rows.map(r => r.part) } : null;
    }),
  };
  return store;
}
export const getDesk = (env: NodeJS.ProcessEnv = process.env): DeskStore => (env.DATABASE_URL ? deskTable(env.DATABASE_URL) : deskFiles(process.cwd(), !!env.VERCEL));
