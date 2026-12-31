import { ItemPage } from '@/components/explore/ItemPage';
import { openOne, titled, type One } from '@/lib/explore/page';

export const generateMetadata = titled('beliefs', 'belief');
export default async function BeliefPage(p: One) { const { s, i } = await openOne(p, 'beliefs', 'belief'); return <ItemPage s={s} i={i} />; }
