import { ApiError, refreshIfNew, route } from '@/lib/updates/api';
import { senderOk } from '@/lib/updates/auth';
import { SENDER } from '@/lib/site';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

/** Called right after research was sent straight to the database, so that it shows at once. Does nothing when the pages already show all of it. */
export const GET = route(async req => {
  if (!senderOk(req.headers.get('authorization'), SENDER)) throw new ApiError(401, 'This has to be signed by whoever sends the data.');
  return { fresh: await refreshIfNew() };
}, { open: true });
