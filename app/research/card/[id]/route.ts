import { cardOf, type FullCard } from '@/lib/card';
import { ahead } from '@/lib/desk/model';
import { readable } from '@/lib/desk/page';
import { fmtDate } from '@/lib/format';

export const dynamic = 'force-dynamic';

/** Asked for when a name in a graph is clicked. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params, m = await readable(), n = m?.node.get(id);
  if (!m) return Response.json({ error: 'Sign in first.' }, { status: 401 });
  if (!n) return Response.json({ error: 'Not on file.' }, { status: 404 });
  const full: FullCard = {
    ...cardOf(m.lens, n, m.edges.filter(e => e.from === id || e.to === id), x => m.node.get(x)), figures: [], moreFigures: 0, news: [],
    dates: m.dates.filter(d => d.about.includes(id) || d.idea === id).map(d => ({ id: d.key, when: fmtDate(d.on), label: d.what, ahead: ahead(m, d) })),
  };
  return Response.json(full, { headers: { 'cache-control': 'private, no-store' } });
}
