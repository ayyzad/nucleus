import { route, setup, signedIn } from '@/lib/updates/api';

/** Whether this visitor is signed in, and what the site's owner still has to set up. */
export const GET = route(async () => ({ signedIn: await signedIn(), missing: await setup() }), { open: true });
