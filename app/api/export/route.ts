import { industryOf, route } from '@/lib/updates/api';
import { asFile, getStore } from '@/lib/updates/store';

/** Everything about one industry as one file: a backup, and what the first load takes. */
export const GET = route(async req => {
  const ind = industryOf(new URL(req.url).searchParams.get('industry')), { version, ...data } = await getStore().read(ind);
  return new Response(asFile(ind.slug, data, version), { headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'content-disposition': `attachment; filename="${ind.slug}-${data.kb.meta.as_of}.json"` } });
});
