import { redirect } from 'next/navigation';
import { Chip } from '@/components/explore/parts';
import { ItemPage } from '@/components/explore/ItemPage';
import { elsewhere } from '@/lib/desk/across';
import { openOne, titled, type One } from '@/lib/explore/page';
import { DESK } from '@/lib/nav';

const KINDS = ['company', 'topic', 'person', 'gov', 'place', 'idea'] as const;
export const generateMetadata = titled('entities', ...KINDS);

export default async function Entity(p: One) {
  const { s, i } = await openOne(p, 'entities', ...KINDS);
  if (i.kind === 'idea') redirect(`${DESK}/ideas/${i.id}`);
  const also = await elsewhere(s.x.m.thing.get(i.id)!);
  return <ItemPage s={s} i={i} side={also.map(a => <Chip key={a.href} soft i={{ icon: 'out', name: `Open in ${a.name}`, href: a.href }} />)} />;
}
