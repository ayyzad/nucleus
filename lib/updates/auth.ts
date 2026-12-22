/** One shared password in front of everything that spends money or changes data, and in front of your own data altogether. */
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';

export const COOKIE = 'nucleus_session';
export const MAX_AGE = 30 * 86_400;
const MIN = 12;
const same = (a: string, b: string) => timingSafeEqual(createHash('sha256').update(a).digest(), createHash('sha256').update(b).digest());
const sign = (password: string, exp: string) => createHmac('sha256', `nucleus session ${password}`).update(exp).digest('base64url');

/** `open`: a development machine with no password set. `off`: deployed without one, so these features stay closed. */
export function authMode(env: NodeJS.ProcessEnv = process.env): 'password' | 'open' | 'off' {
  if ((env.APP_PASSWORD ?? '').length >= MIN) return 'password';
  return env.NODE_ENV === 'development' && !env.APP_PASSWORD ? 'open' : 'off';
}
export const passwordOk = (given: string, env: NodeJS.ProcessEnv = process.env) => authMode(env) === 'password' && same(given, env.APP_PASSWORD!);
export function newToken(now = Date.now(), env: NodeJS.ProcessEnv = process.env): string {
  const exp = String(Math.floor(now / 1000) + MAX_AGE);
  return `${exp}.${sign(env.APP_PASSWORD!, exp)}`;
}
export function tokenOk(token: string | undefined, now = Date.now(), env: NodeJS.ProcessEnv = process.env): boolean {
  if (authMode(env) === 'open') return true;
  if (authMode(env) === 'off' || !token) return false;
  const [exp, sig] = token.split('.');
  return /^\d+$/.test(exp) && !!sig && same(sig, sign(env.APP_PASSWORD!, exp)) && Number(exp) * 1000 > now;
}
/** With a database behind it the site holds your own data, so reading it needs the password too. PUBLIC_SITE=1 opens the pages to everyone. */
export const readNeedsPassword = (env: NodeJS.ProcessEnv = process.env) => !!env.DATABASE_URL && env.PUBLIC_SITE !== '1' && authMode(env) !== 'open';
/** The scheduler proves itself with CRON_SECRET, which the host sends along. */
export const cronOk = (header: string | null, env: NodeJS.ProcessEnv = process.env) => (env.CRON_SECRET ?? '').length >= 16 && !!header && same(header, `Bearer ${env.CRON_SECRET}`);
/** Where to go after signing in: a page of this site, never another address. */
export const localPath = (p: unknown) => (typeof p === 'string' && /^\/(?![/\\])[^\s\\]*$/.test(p) ? p : '/');

/** A request that changes something must come from this site's own pages. */
export function sameOrigin(h: Headers): boolean {
  const origin = h.get('origin');
  try { return !!origin && new URL(origin).host === (h.get('x-forwarded-host') ?? h.get('host')); } catch { return false; }
}
