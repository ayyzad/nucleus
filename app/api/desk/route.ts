import { gunzipSync } from 'node:zlib';
import { parseDesk } from '@/lib/desk/check';
import { getDesk } from '@/lib/desk/store';
import { ApiError, refresh, route } from '@/lib/updates/api';
import { ChangesetError } from '@/lib/updates/apply';

/** Sent packed, because a host takes only a few megabytes at a time. The cap is on what comes out, so a small file cannot fill the memory. */
const MOST_IN = 4_400_000, MOST_OUT = 40_000_000;

/** Loads a research file, or some of its parts. */
export const POST = route(async req => {
  const body = Buffer.from(await req.arrayBuffer());
  if (body.length > MOST_IN) throw new ApiError(413, 'The file is too large to send from here. Load it from your own machine: npm run db -- load-research <file>');
  let raw: unknown;
  try { raw = JSON.parse((body[0] === 0x1f && body[1] === 0x8b ? gunzipSync(body, { maxOutputLength: MOST_OUT }) : body).toString('utf8')); } catch { throw new ApiError(400, 'That is not a research file. It has to be JSON.'); }
  try {
    const parts = await getDesk().load(parseDesk(raw), 'Loaded from the site');
    await refresh();
    return { parts };
  } catch (e) {
    if (!(e instanceof ChangesetError)) throw e;
    throw new ApiError(422, `Nothing was loaded. The file has ${e.problems.length} ${e.problems.length === 1 ? 'problem' : 'problems'}:\n${e.problems.slice(0, 12).join('\n')}`);
  }
});
/** Takes back the last load. */
export const DELETE = route(async () => {
  const gone = await getDesk().undo();
  if (!gone) throw new ApiError(409, 'There is nothing to take back.');
  await refresh();
  return { parts: gone.parts };
});
