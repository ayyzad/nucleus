/**
 * The data as the running site reads it. Visitors never reach the database: the host keeps a packed copy of each version,
 * and a note of which version is the newest. So a visit neither wakes a sleeping database nor takes anything out of it,
 * which is what a free database plan counts, and the site stays up while the database is down.
 */
import { createHash } from 'node:crypto';
import { gunzipSync, gzipSync } from 'node:zlib';
import { revalidatePath, revalidateTag, unstable_cache } from 'next/cache';
import { cache } from 'react';
import { industries } from '@/industries';
import type { Dataset, IndustryConfig } from '@/industries/types';
import { getDesk, whole, type Kept } from '@/lib/desk/store';
import type { Desk } from '@/lib/desk/types';
import { briefOf, type Brief } from '@/lib/found/pick';
import { getFound, type Found, type Month } from '@/lib/found/store';
import { pgStore, stampOf, type PgStore } from './updates/pg';
import { getStore, type Held, type Store } from './updates/store';

/** The host keeps nothing over 2 MB in one piece. */
const PIECE = 1_500_000;
/** What `make` gives, kept by the host under this name for good. A name has to stand for one version, because nothing ever clears it. */
async function kept<T>(name: string, make: () => Promise<T>): Promise<T> {
  let made: Promise<{ value: T; text: string; id: string }> | undefined;
  const whole = () => (made ??= make().then(value => { const text = gzipSync(JSON.stringify(value)).toString('base64'); return { value, text, id: createHash('sha256').update(text).digest('hex') }; }));
  const piece = (i: number) => unstable_cache(async () => { const w = await whole(); return { id: w.id, of: Math.ceil(w.text.length / PIECE), text: w.text.slice(i * PIECE, (i + 1) * PIECE) }; }, ['kept', name, String(i)])();
  const first = await piece(0), all = [first, ...await Promise.all(Array.from({ length: first.of - 1 }, (_, i) => piece(i + 1)))];
  if (made) return (await made).value;
  // the host may have dropped one piece and not the others, and pieces packed at different times do not fit together
  return all.every(p => p.id === first.id) ? JSON.parse(gunzipSync(Buffer.from(all.map(p => p.text).join(''), 'base64')).toString('utf8')) : make();
}

const database = (): PgStore | null => (process.env.DATABASE_URL ? pgStore(process.env.DATABASE_URL, kept) : null);
/** The store for the site's own routes. A job that starts on a fresh server takes its copy from the host, not from the database. */
export const liveStore = (): Store => database() ?? getStore();

interface Index { data: Held[]; desk: Kept | null; /** Facts from articles, by month. Missing in a copy the host kept from before there were any. */ found?: Month[] }
const INDEX = 'index', ask = async (): Promise<Index> => ({ data: await liveStore().list(), desk: await getDesk().held(), found: await getFound().held() });
/** Asked for again after a save, and once a day in case something was changed from the command line. */
const known = unstable_cache(ask, [INDEX], { tags: [INDEX], revalidate: 86_400 });
/** What there is, and at which version. While developing, and with files, it is looked up every time. */
export const index = cache((): Promise<Index> => (process.env.DATABASE_URL && process.env.NODE_ENV === 'production' ? known() : ask()));

export const dataAt = (ind: IndustryConfig, h: Held): Promise<Dataset> => database()?.at(ind, h) ?? getStore().read(ind);
/** A copy the host packed before a new part was added does not have that part, and it outlives a publish, so the gaps are filled here too. */
export const deskAt = async (h: Kept): Promise<Desk> => (process.env.DATABASE_URL ? whole(await kept(`desk ${stampOf(h)}`, () => getDesk().read())) : getDesk().read());

/** What this server opened last, so that one visit after another does not unpack the same month again. */
const opened = new Map<string, Promise<unknown>>(), OPEN = 60;
function once<T>(name: string, make: () => Promise<T>): Promise<T> {
  const had = opened.get(name) as Promise<T> | undefined, now = had ?? (process.env.DATABASE_URL ? kept(name, make) : make());
  opened.delete(name); opened.set(name, now);
  if (!had) now.catch(() => opened.delete(name));
  if (opened.size > OPEN) opened.delete(opened.keys().next().value!);
  return now;
}
export interface FoundMonth { month: string; brief: Brief; open: () => Promise<Found[]> }
/** The facts from articles, newest month first. Each month is kept twice: whole, and as a short count that every page can read. */
export const foundMonths = cache(async (): Promise<FoundMonth[]> => Promise.all(((await index()).found ?? []).map(async m => {
  const open = () => once(`found ${m.month} ${m.stamp}`, () => getFound().read(m.month));
  return { month: m.month, open, brief: await once(`found brief ${m.month} ${m.stamp}`, async () => briefOf(await open())) };
})));

/**
 * Pages are kept between visits, so a save has to say that they are out of date. Every page looks at the index, so clearing
 * that clears them all. Clearing by path would throw away the packed copies too, and each server would fetch them again.
 */
export async function refresh() {
  if (!process.env.DATABASE_URL) return revalidatePath('/', 'layout');
  for (const i of industries) await database()?.shelve(i.slug);
  revalidateTag(INDEX, { expire: 0 });
}
/**
 * For a job: only if there is something the pages do not show yet, whoever saved it. Making every page again for nothing costs too.
 * The host keeps a note for each state the pages were cleared for. Asking what the pages hold would not do: every bundle has its
 * own copy of the index, so after a publish a job would look at one it has just made, and find nothing new.
 */
export async function refreshIfNew(): Promise<boolean> {
  const x = await ask(), now = JSON.stringify([...x.data.map(h => [h.industry, stampOf(h)]), x.desk && stampOf(x.desk), ...(x.found ?? []).map(m => [m.month, m.stamp])]);
  let fresh = !process.env.DATABASE_URL;
  if (!fresh) await unstable_cache(async () => { fresh = true; return true; }, ['cleared for', createHash('sha256').update(now).digest('hex')])();
  if (fresh) await refresh();
  return fresh;
}
