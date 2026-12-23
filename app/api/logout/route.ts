import { cookies } from 'next/headers';
import { route } from '@/lib/updates/api';
import { COOKIE, HINT } from '@/lib/updates/auth';

export const POST = route(async () => {
  const jar = await cookies();
  jar.delete(COOKIE); jar.delete(HINT);
  return { ok: true };
}, { open: true });
