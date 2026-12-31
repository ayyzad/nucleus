import type { NextRequest } from 'next/server';
import { readable } from '@/lib/desk/page';
import { answer, asked } from '@/lib/search/answer';
import { researchFinder } from '@/lib/search/research';

export const dynamic = 'force-dynamic';

/** The best matches for what was typed, by id. The names come from search-index. */
export async function GET(req: NextRequest) {
  const m = await readable();
  return m ? answer(researchFinder(m), asked(req)) : Response.json({ error: 'Sign in first.' }, { status: 401 });
}
