import { getIndustry } from '@/industries';
import { HOST_LIMIT, hostRun, RESEARCH, researchMissing } from '@/lib/research/run';
import { ApiError, claudeKey, refresh, route } from '@/lib/updates/api';
import { cronOk } from '@/lib/updates/auth';
import { getStore } from '@/lib/updates/store';

export const dynamic = 'force-dynamic';
export const maxDuration = 300;

/** Called once a day by the schedule in vercel.json. A second call within six hours does nothing, so it cannot spend twice. */
export const GET = route(async req => {
  if (!cronOk(req.headers.get('authorization'))) throw new ApiError(401, 'The scheduler has to send CRON_SECRET, at least 16 characters.');
  const store = getStore(), no = await store.blocked() ?? researchMissing() ?? (claudeKey() ? null : 'Set ANTHROPIC_API_KEY.');
  if (no) return { skipped: no };
  const out: Record<string, unknown> = {}, begun = Date.now();
  for (const { industry } of await store.list()) {
    const ind = getIndustry(industry);
    if (!ind) continue;
    const last = (await store.read(ind)).inbox.runs.find(r => r.check === RESEARCH);
    if (last && Date.now() - Date.parse(last.at) < 6 * 3_600_000) out[industry] = 'not due';
    // several industries share one call's time, so the next one only starts if there is enough left
    else if (Date.now() - begun > HOST_LIMIT.start) out[industry] = 'no time left';
    else { const r = await hostRun(store, ind, begun); out[industry] = { summary: r.summary, problems: r.errors }; }
  }
  refresh();
  return out;
}, { open: true });
