import { redirect } from 'next/navigation';
import { industries } from '@/industries';
import { heldDesk } from '@/lib/desk/page';
import { DESK } from '@/lib/nav';
import { signedIn } from '@/lib/updates/api';
import { deskNeedsPassword } from '@/lib/updates/auth';

export const dynamic = 'force-dynamic';

/** All research for whoever may read it, and the industries for everyone else. An address with a question in it is an old link to the only industry. */
export default async function Home({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const asked = Object.entries(await searchParams).flatMap(([k, v]) => [v ?? []].flat().map(x => [k, x])), only = industries.length === 1 ? `/${industries[0].slug}` : null;
  if (asked.length && only) redirect(`${only}?${new URLSearchParams(asked)}`);
  // a visitor is sent on without asking the database, so the home page and the saved pages behind it still open when it is down
  const desk = deskNeedsPassword() && !(await signedIn()) ? null : await heldDesk().catch(() => null);
  redirect(desk && (desk.sample || await signedIn()) ? DESK : only ?? '/start');
}
