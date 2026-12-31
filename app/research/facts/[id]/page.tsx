import { ItemPage } from '@/components/explore/ItemPage';
import { openOne, titled, type One } from '@/lib/explore/page';

export const generateMetadata = titled('facts', 'fact');
export default async function FactPage(p: One) { const { s, i } = await openOne(p, 'facts', 'fact'); return <ItemPage s={s} i={i} />; }
