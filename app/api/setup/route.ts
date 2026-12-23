import { passwordProblem, route, setup, signedIn } from '@/lib/updates/api';

/** Whether this visitor is signed in, and for the owner what is still to be set up. Anyone else only learns that there is no password yet. */
export const GET = route(async () => {
  const mine = await signedIn(), no = passwordProblem();
  return { signedIn: mine, missing: mine ? await setup() : no ? [{ what: 'A password', fix: no }] : [] };
}, { open: true });
