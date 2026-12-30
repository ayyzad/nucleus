import { cardOf, type FullCard } from '@/lib/card';
import { fmtDate, human, unitLabel } from '@/lib/format';
import { newsAbout, storyKey } from '@/lib/news';
import { metricRows } from '@/lib/rows';
import { load, onFirstVisit, type PageProps } from '@/lib/page';

export const dynamic = 'force-static';
export const revalidate = 86_400;
export const generateStaticParams = onFirstVisit;

/** Asked for when a name in a chart or on the map is clicked, or a company's row is opened, so no page carries everyone's links. */
export async function GET(_: Request, { params }: PageProps<{ id: string }>) {
  const { m, ind, p } = await load(params), n = m.nodeById.get(p.id);
  if (!n) return Response.json({ error: 'Not on file.' }, { status: 404 });
  const figures = metricRows(m, m.get(n.id)), own = (x: { entity: string }) => x.entity === n.id;
  const full: FullCard = {
    ...cardOf(ind.lens, n, m.rels.get(n.id)!.map(m.edge), id => m.nodeById.get(id)),
    figures: figures.slice(0, 4).map(f => ({ id: f.id, name: human(f.key), value: f.shown + (unitLabel(f.unit) && `${/^%/.test(unitLabel(f.unit)) ? '' : ' '}${unitLabel(f.unit).replaceAll('_', ' ')}`), when: [f.kind === 'actual' ? '' : human(f.kind).toLowerCase(), f.date && `${f.due ? 'due ' : ''}${fmtDate(f.date, f.prec)}`].filter(Boolean).join(', ') })), moreFigures: Math.max(0, figures.length - 4),
    dates: [...m.upcoming.filter(own).slice(0, 3), ...m.past.filter(own).slice(0, 3)].map(x => ({ id: x.id, when: fmtDate(x.start, x.precision), label: x.label, ahead: x.phase === 'upcoming' })),
    news: newsAbout(m, n.id, 3).map(x => ({ key: storyKey(x), when: fmtDate(x.date), title: x.point ?? x.title.split(' :: ')[0] })),
  };
  return Response.json(full);
}
