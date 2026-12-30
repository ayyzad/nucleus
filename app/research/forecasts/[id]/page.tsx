import { ItemPage } from '@/components/explore/ItemPage';
import { openOne, titled, type One } from '@/lib/explore/page';

export const generateMetadata = titled('forecasts', 'forecast');
export default async function ForecastPage(p: One) { const { s, i } = await openOne(p, 'forecasts', 'forecast'); return <ItemPage s={s} i={i} />; }
