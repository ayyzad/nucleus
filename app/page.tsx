import { redirect } from 'next/navigation';
import { industries } from '@/industries';
import { heldDesk } from '@/lib/desk/page';
import { DESK } from '@/lib/nav';
import { signedIn } from '@/lib/updates/api';

export const dynamic = 'force-dynamic';

/** All research for whoever may read it, and the industries for everyone else. An address with a question in it is an old link to the only industry. */
export default async function Home({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const asked = Object.entries(await searchParams).flatMap(([k, v]) => [v ?? []].flat().map(x => [k, x])), desk = await heldDesk();
  if (asked.length && industries.length === 1) redirect(`/${industries[0].slug}?${new URLSearchParams(asked)}`);
  redirect(desk && (desk.sample || await signedIn()) ? DESK : '/start');
}
