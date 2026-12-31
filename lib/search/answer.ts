import type { NextRequest } from 'next/server';
import { find, type Finder } from './find';
import { ranked } from './rank';

/** Nobody types more than this, and a longer text would only cost time. */
const LONGEST = 120;
const asked = (req: NextRequest) => (req.nextUrl.searchParams.get('q') ?? '').slice(0, LONGEST);
/** Kept by the reader's own browser for a few minutes, so typing a word again does not ask again. */
const KEEP = { headers: { 'cache-control': 'private, max-age=300' } };
/** With `best=1` the same matches in the order of the ranking model, or nothing at all when it could not say. */
export async function answer(f: Finder, req: NextRequest, trust?: number) {
  const q = asked(req);
  if (req.nextUrl.searchParams.get('best') !== '1') return Response.json(find(f, q), KEEP);
  const best = await ranked(f, q, trust);
  return best ? Response.json(best, KEEP) : new Response(null, { status: 204, headers: { 'cache-control': 'no-store' } });
}
