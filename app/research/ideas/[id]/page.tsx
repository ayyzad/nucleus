import { ItemPage } from '@/components/explore/ItemPage';
import { openOne, titled, type One } from '@/lib/explore/page';

export const generateMetadata = titled('ideas', 'idea');
export default async function IdeaPage(p: One) { const { s, i } = await openOne(p, 'ideas', 'idea'); return <ItemPage s={s} i={i} />; }
