/**
 * Where the data lives. With DATABASE_URL set that is Postgres. Without it, it is one JSON file per industry in /data,
 * which Git ignores, and where there is none yet, the made-up sample in /sample.
 */
import { mkdir, readdir, readFile, rename, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { Dataset, IndustryConfig } from '@/industries/types';
import { pgStore } from './pg';
import { inboxOf } from './types';

export interface Snapshot extends Dataset { /** Changes with every save. */ version: string }
export type Where = 'database' | 'files';
/** Someone else saved in between. Read again and retry. */
export class StaleError extends Error {}

export interface Held { industry: string; version: string; /** When that version was saved, where the store knows. */ at?: string; /** Made-up data that ships with the code. */ sample: boolean }
export interface Store {
  where: Where;
  /** Null when it can keep what is written, otherwise what to do about it. */
  blocked: () => Promise<string | null>;
  /** The industries it has data for. Cheap, so pages can ask it whether what they hold is current. */
  list: () => Promise<Held[]>;
  read: (ind: IndustryConfig) => Promise<Snapshot>;
  /** Saves the given parts together or not at all, and only if the data is still at version `base`. */
  write: (ind: IndustryConfig, base: string, change: Partial<Dataset>, reason: string) => Promise<void>;
  /** Puts in the first data for an industry. */
  create: (ind: IndustryConfig, data: Dataset) => Promise<void>;
  setting: <T>(key: string) => Promise<T | null>;
  setSetting: (key: string, value: unknown) => Promise<void>;
}

/** The parts of a file, in the order they are written. */
export const asFile = (industry: string, d: Dataset, version?: string) => `${JSON.stringify({ industry, ...(version ? { version } : {}), kb: d.kb, log: d.log, inbox: d.inbox, picks: d.picks }, null, 2)}\n`;

export function fileStore(root = process.cwd(), deployed = false): Store {
  const at = (...p: string[]) => join(/*turbopackIgnore: true*/ root, ...p);
  const json = async (dir: string, name: string) => JSON.parse(await readFile(at(dir, `${name}.json`), 'utf8'));
  const names = async (dir: string) => (await readdir(at(dir)).catch(() => [])).filter(f => /^[a-z][a-z0-9_]*\.json$/.test(f)).map(f => f.slice(0, -5));
  // your own data hides the sample completely, so the two never mix
  const held = async () => { const own = await names('data'); return own.length ? { dir: 'data', list: own } : { dir: 'sample', list: await names('sample') }; };
  const version = async (dir: string, name: string) => { const s = await stat(at(dir, `${name}.json`)); return `${dir}:${s.mtimeMs}:${s.size}`; };
  const put = async (industry: string, d: Dataset) => { await mkdir(at('data'), { recursive: true }); const to = at('data', `${industry}.json`); await writeFile(`${to}.part`, asFile(industry, d)); await rename(`${to}.part`, to); };
  // looking at the version and writing are two steps, so saves wait for each other: otherwise two pages of a run could both pass the look
  let queue: Promise<unknown> = Promise.resolve();
  const inTurn = <T>(fn: () => Promise<T>): Promise<T> => { const mine = queue.then(fn, fn); queue = mine.catch(() => {}); return mine; };
  const store: Store = {
    where: 'files',
    async blocked() {
      if (deployed) return 'Connect a database and set DATABASE_URL. Files on a deployed site do not last.';
      return (await held()).dir === 'sample' ? 'This is the sample data, which stays as it is. Load data of your own first.' : null;
    },
    async list() { const { dir, list } = await held(); return Promise.all(list.map(async industry => ({ industry, version: await version(dir, industry), sample: dir === 'sample' }))); },
    async read(ind) {
      const { dir } = await held(), v = await version(dir, ind.slug), { kb, log, inbox, picks } = await json(dir, ind.slug);
      return { version: v, kb, log, inbox: inboxOf(inbox), picks };
    },
    async write(ind, base, change) {
      const no = await store.blocked();
      if (no) throw new Error(no);
      await inTurn(async () => {
        const { version: now, ...old } = await store.read(ind);
        if (now !== base) throw new StaleError('The data changed while this was being saved.');
        await put(ind.slug, { ...old, ...Object.fromEntries(Object.entries(change).filter(([, v]) => v)) } as Dataset);
      });
    },
    async create(ind, data) {
      if ((await names('data')).includes(ind.slug)) throw new Error(`There is data for ${ind.slug} already.`);
      await put(ind.slug, data);
    },
    async setting(key) { try { return (await json('data', `settings/${key}`)); } catch (e) { if ((e as NodeJS.ErrnoException).code === 'ENOENT') return null; throw e; } },
    async setSetting(key, value) { await mkdir(at('data', 'settings'), { recursive: true }); await writeFile(at('data', 'settings', `${key}.json`), `${JSON.stringify(value, null, 2)}\n`); },
  };
  return store;
}

/** Holds everything in memory and writes nowhere: for trying something out on real data. */
export function memoryStore(first: Dataset): Store {
  let v = 1, d = first;
  const no = async () => { throw new Error('Not in a trial run.'); };
  return {
    where: 'files', blocked: async () => null, list: async () => [], read: async () => ({ ...d, version: String(v) }), create: no, setting: async () => null, setSetting: no,
    async write(_, base, change) { if (base !== String(v)) throw new StaleError('The data changed while this was being saved.'); v++; d = { ...d, ...Object.fromEntries(Object.entries(change).filter(([, x]) => x)) } as Dataset; },
  };
}

export const getStore = (env: NodeJS.ProcessEnv = process.env): Store => (env.DATABASE_URL ? pgStore(env.DATABASE_URL) : fileStore(process.cwd(), !!env.VERCEL));
