import { cookies } from 'next/headers';
import { BASE_PATH } from '@/lib/site';
import { ApiError, bodyOf, route } from '@/lib/updates/api';
import { authMode, COOKIE, HINT, MAX_AGE, newToken, passwordOk, tries } from '@/lib/updates/auth';

export const POST = route(async req => {
  const { password } = await bodyOf(req);
  if (authMode() !== 'password') throw new ApiError(503, 'No password is set up. Set APP_PASSWORD, at least 12 characters.');
  const by = tries(req.headers.get('x-real-ip') ?? req.headers.get('x-forwarded-for')?.split(',')[0].trim() ?? 'unknown');
  if (by.left() <= 0) throw new ApiError(429, 'Too many wrong passwords. Try again in 15 minutes.');
  if (typeof password !== 'string' || !passwordOk(password)) {
    by.failed(); // counted before the wait, so many at once do not slip through
    await new Promise(r => setTimeout(r, 1000)); // slows guessing
    throw new ApiError(401, 'That password is not right.');
  }
  by.clear();
  const jar = await cookies(), how = { sameSite: 'lax' as const, secure: process.env.NODE_ENV === 'production', path: BASE_PATH, maxAge: MAX_AGE };
  jar.set(COOKIE, newToken(), { ...how, httpOnly: true }); jar.set(HINT, '1', how);
  return { ok: true };
}, { open: true });
