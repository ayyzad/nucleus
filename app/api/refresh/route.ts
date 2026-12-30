import { refresh, route } from '@/lib/updates/api';

/** Shows what was changed from the command line. Saving on the site does this by itself, and the daily jobs do it too. */
export const POST = route(async () => { await refresh(); return { ok: true }; });
