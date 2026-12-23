import { redirect } from 'next/navigation';
import { ownerOnly } from '@/lib/owner';
import { held } from '@/lib/page';

export const dynamic = 'force-dynamic';

/** The short address to remember. The pages themselves sit under each industry. */
export default async function Admin() {
  await ownerOnly('/admin');
  const first = (await held())[0];
  redirect(first ? `/${first.industry}/admin` : '/');
}
