import { cookies } from 'next/headers';
import { ApiError, bodyOf, route } from '@/lib/updates/api';
import { authMode, COOKIE, MAX_AGE, newToken, passwordOk } from '@/lib/updates/auth';

export const POST = route(async req => {
  const { password } = await bodyOf(req);
  if (authMode() !== 'password') throw new ApiError(503, 'No password is set up. Set APP_PASSWORD, at least 12 characters.');
  if (typeof password !== 'string' || !passwordOk(password)) {
    await new Promise(r => setTimeout(r, 1000)); // slows guessing
    throw new ApiError(401, 'That password is not right.');
  }
  (await cookies()).set(COOKIE, newToken(), { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/', maxAge: MAX_AGE });
  return { ok: true };
}, { open: true });
