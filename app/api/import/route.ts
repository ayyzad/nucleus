import { getIndustry } from '@/industries';
import { ApiError, bodyOf, refresh, route } from '@/lib/updates/api';
import { ChangesetError } from '@/lib/updates/apply';
import { parseDataset } from '@/lib/updates/gate';
import { getStore } from '@/lib/updates/store';

export const maxDuration = 60;

/** First load of an industry, from the file `npm run db -- export` or the set-up page gives you. Never writes over data that is there. */
export const POST = route(async req => {
  const raw = await bodyOf(req, 20_000_000), store = getStore();
  if (store.where !== 'database') throw new ApiError(503, 'Connect a database first and set DATABASE_URL. On your own machine you can put the file in /data instead.');
  let file: ReturnType<typeof parseDataset>;
  try { file = parseDataset(raw, getIndustry); }
  catch (e) { if (e instanceof ChangesetError) throw new ApiError(422, `This file does not fit:\n${e.problems.slice(0, 8).join('\n')}${e.problems.length > 8 ? `\nand ${e.problems.length - 8} more` : ''}`); throw e; }
  if ((await store.list()).some(h => h.industry === file.ind.slug)) throw new ApiError(409, `The database already has data for ${file.ind.sector.toLowerCase()}. To replace it, use npm run db -- load.`);
  await store.create(file.ind, file.data);
  refresh();
  return { slug: file.ind.slug, entities: file.data.kb.entities.length };
});
