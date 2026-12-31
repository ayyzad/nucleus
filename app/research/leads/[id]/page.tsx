import { ItemPage } from '@/components/explore/ItemPage';
import { openOne, titled, type One } from '@/lib/explore/page';

export const generateMetadata = titled('leads', 'lead');
export default async function LeadPage(p: One) { const { s, i } = await openOne(p, 'leads', 'lead'); return <ItemPage s={s} i={i} />; }
