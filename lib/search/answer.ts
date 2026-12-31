import type { NextRequest } from 'next/server';
import { find, type Finder } from './find';

/** Nobody types more than this, and a longer text would only cost time. */
const LONGEST = 120;
export const asked = (req: NextRequest) => (req.nextUrl.searchParams.get('q') ?? '').slice(0, LONGEST);
/** Kept by the reader's own browser for a few minutes, so typing a word again does not ask again. */
export const answer = (f: Finder, q: string) => Response.json(find(f, q), { headers: { 'cache-control': 'private, max-age=300' } });
