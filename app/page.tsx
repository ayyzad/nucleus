import { redirect } from 'next/navigation';
import { industries } from '@/industries';
import { heldDesk } from '@/lib/desk/page';
import { DESK } from '@/lib/nav';

export const dynamic = 'force-dynamic';

/** All research once there is some, and before that the industries. An address with a question in it is an old link to the only industry. */
export default async function Home({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const asked = Object.entries(await searchParams).flatMap(([k, v]) => [v ?? []].flat().map(x => [k, x])), only = industries.length === 1 ? `/${industries[0].slug}` : null;
  if (asked.length && only) redirect(`${only}?${new URLSearchParams(asked)}`);
  // should the database be down on the very first visit, the industry's pages may still be there
  redirect(await heldDesk().catch(() => null) ? DESK : only ?? '/start');
}
