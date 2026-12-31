import { load, onFirstVisit, type PageProps } from '@/lib/page';
import { industryItems } from '@/lib/search/industry';

export const dynamic = 'force-static';
export const generateStaticParams = onFirstVisit;

/** Loaded the first time search is opened, so it does not weigh on every page. */
export async function GET(_: Request, { params }: PageProps) {
  return Response.json(industryItems((await load(params)).m).map(x => x.item));
}
