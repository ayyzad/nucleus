import { redirect } from 'next/navigation';
import { signedIn } from './updates/api';

/** First line of every admin page. proxy.ts turns visitors away before this, so it only matters if an address ever slips past that. */
export async function ownerOnly(path: string) {
  if (!(await signedIn())) redirect(`/login?next=${encodeURIComponent(path)}`);
}
