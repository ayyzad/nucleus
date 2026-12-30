import { decide, hostRun, researchMissing } from '@/lib/research/run';
import { ApiError, bodyOf, claudeKey, industryOf, refresh, route, writable } from '@/lib/updates/api';

export const maxDuration = 300;

/** Runs the research now, or takes a person's answer to one held change. */
export const POST = route(async req => {
  const { industry, action, id } = await bodyOf(req), ind = industryOf(industry), store = await writable();
  if (action === 'run') {
    const no = researchMissing() ?? (claudeKey() ? null : 'Set ANTHROPIC_API_KEY.');
    if (no) throw new ApiError(503, no);
    const r = await hostRun(store, ind);
    await refresh();
    return { summary: r.summary, problems: r.errors };
  }
  if ((action !== 'save' && action !== 'dismiss') || typeof id !== 'string') throw new ApiError(400, 'The request was not readable.');
  if (!(await store.read(ind)).inbox.held.some(h => h.id === id)) throw new ApiError(409, 'This one has already been decided.');
  await decide(store, ind, id, action === 'save');
  await refresh();
  return { ok: true };
});
