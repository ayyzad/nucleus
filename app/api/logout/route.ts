import { cookies } from 'next/headers';
import { BASE_PATH } from '@/lib/site';
import { route } from '@/lib/updates/api';
import { COOKIE, HINT } from '@/lib/updates/auth';

export const POST = route(async () => {
  const jar = await cookies();
  for (const name of [COOKIE, HINT]) jar.delete({ name, path: BASE_PATH });
  return { ok: true };
}, { open: true });
