import { readable } from '@/lib/desk/page';
import { researchItems } from '@/lib/search/research';

export const dynamic = 'force-dynamic';

export async function GET() {
  const m = await readable();
  if (!m) return Response.json({ error: 'Sign in first.' }, { status: 401 });
  return Response.json(researchItems(m).map(x => x.item), { headers: { 'cache-control': 'private, no-store' } });
}
