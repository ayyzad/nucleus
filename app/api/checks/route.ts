import { ApiError, bodyOf, industryOf, refresh, route, writable } from '@/lib/updates/api';
import { CHECKS } from '@/lib/updates/checks';
import { runAndSave } from '@/lib/updates/run';

export const maxDuration = 300;

/** Runs one check now. The page goes through them one at a time, so none runs into the host's time limit. */
export const POST = route(async req => {
  const { industry, check } = await bodyOf(req), ind = industryOf(industry);
  if (!CHECKS.some(c => c.id === check)) throw new ApiError(404, 'No such check.');
  const { found, failed } = await runAndSave(await writable(), ind, { only: [check as string], force: true });
  await refresh();
  return { found, error: failed[0]?.error ?? null };
});
