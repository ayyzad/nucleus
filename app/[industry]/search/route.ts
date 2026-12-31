import type { NextRequest } from 'next/server';
import { load, type PageProps } from '@/lib/page';
import { answer, asked } from '@/lib/search/answer';
import { industryFinder } from '@/lib/search/industry';

export const dynamic = 'force-dynamic';

/** The best matches for what was typed, by id. The names come from search-index. */
export async function GET(req: NextRequest, { params }: PageProps) {
  return answer(industryFinder((await load(params)).m), asked(req));
}
