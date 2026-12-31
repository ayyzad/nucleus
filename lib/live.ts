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

interface Index { data: Held[]; desk: Kept | null }
const INDEX = 'index', ask = async (): Promise<Index> => ({ data: await liveStore().list(), desk: await getDesk().held() });
/** Asked for again after a save, and once a day in case something was changed from the command line. */
const known = unstable_cache(ask, [INDEX], { tags: [INDEX], revalidate: 86_400 });
/** What there is, and at which version. While developing, and with files, it is looked up every time. */
export const index = cache((): Promise<Index> => (process.env.DATABASE_URL && process.env.NODE_ENV === 'production' ? known() : ask()));

export const dataAt = (ind: IndustryConfig, h: Held): Promise<Dataset> => database()?.at(ind, h) ?? getStore().read(ind);
/** A copy the host packed before a new part was added does not have that part, and it outlives a publish, so the gaps are filled here too. */
export const deskAt = async (h: Kept): Promise<Desk> => (process.env.DATABASE_URL ? whole(await kept(`desk ${stampOf(h)}`, () => getDesk().read())) : getDesk().read());

/**
 * Pages are kept between visits, so a save has to say that they are out of date. Every page looks at the index, so clearing
 * that clears them all. Clearing by path would throw away the packed copies too, and each server would fetch them again.
 */
export async function refresh() {
  if (!process.env.DATABASE_URL) return revalidatePath('/', 'layout');
  for (const i of industries) await database()?.shelve(i.slug);
  revalidateTag(INDEX, { expire: 0 });
}
/** For a job: only if there is something the pages do not show yet, whoever saved it. Making every page again for nothing costs too. */
export async function refreshIfNew(): Promise<boolean> {
  const stamps = (x: Index) => JSON.stringify([...x.data.map(h => [h.industry, stampOf(h)]), x.desk && stampOf(x.desk)]), now = stamps(await ask());
  if (process.env.DATABASE_URL && now === stamps(await known().catch(ask))) return false;
  await refresh();
  return true;
}
