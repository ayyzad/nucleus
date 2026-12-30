import { getIndustry } from '@/industries';
import { ApiError, refreshIfNew, route } from '@/lib/updates/api';
import { cronOk } from '@/lib/updates/auth';
import { CHECKS } from '@/lib/updates/checks';
import { runAndSave } from '@/lib/updates/run';
import { liveStore } from '@/lib/live';

export const dynamic = 'force-dynamic';
export const maxDuration = 300;

/** Called once a day per check by the schedule in vercel.json. Does nothing when the check is not due yet, so a repeated call is harmless. */
export const GET = route(async (req, { params }: { params: Promise<{ check: string }> }) => {
  if (!cronOk(req.headers.get('authorization'))) throw new ApiError(401, 'The scheduler has to send CRON_SECRET, at least 16 characters.');
  const { check } = await params, store = liveStore(), out: Record<string, unknown> = {};
  if (!CHECKS.some(c => c.id === check)) throw new ApiError(404, 'No such check.');
  if (await store.blocked()) return { skipped: 'There is no database.' };
  for (const { industry } of await store.list()) {
    const ind = getIndustry(industry);
    if (ind) { const r = await runAndSave(store, ind, { only: [check] }); out[industry] = r.ran.length ? r.ran.map(x => (x.ok ? `${x.found} new` : `failed: ${x.error}`)).join() : 'not due'; }
  }
  await refreshIfNew();
  return out;
}, { open: true });
