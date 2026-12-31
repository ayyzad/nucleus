import type { NextRequest } from 'next/server';
import { load, type PageProps } from '@/lib/page';
import { answer } from '@/lib/search/answer';
import { industryFinder } from '@/lib/search/industry';

export const dynamic = 'force-dynamic';

/** The ranking model cannot see which companies are well linked, so here its order counts for half. */
const TRUST = 0.5;

/** The best matches for what was typed, by id. The names come from search-index. */
export async function GET(req: NextRequest, { params }: PageProps) {
  return answer(industryFinder((await load(params)).m), req, TRUST);
}
