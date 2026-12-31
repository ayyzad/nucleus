import { ItemPage } from '@/components/explore/ItemPage';
import { openOne, titled, type One } from '@/lib/explore/page';

export const generateMetadata = titled('dates', 'date');
export default async function DatePage(p: One) { const { s, i } = await openOne(p, 'dates', 'date'); return <ItemPage s={s} i={i} />; }
