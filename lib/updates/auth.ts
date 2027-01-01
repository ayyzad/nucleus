/** One shared password in front of everything that spends money or changes data, and in front of your own data altogether. */
import { createHash, createHmac, createPublicKey, timingSafeEqual, verify } from 'node:crypto';

export { HINT } from './session';
export const COOKIE = 'nucleus_access';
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
/** The pages only the owner may see, whatever PUBLIC_SITE says. */
export const isAdmin = (pathname: string) => /^(\/[^/]+)?\/admin(\/|$)/.test(pathname);

/** Ten wrong passwords from one address close sign-in to it for a while. Kept in memory, so each running copy of the server counts for itself. */
const MOST = 10, WHILE = 15 * 60_000, wrong = new Map<string, number[]>();
export function tries(who: string, now = Date.now()) {
  const recent = () => (wrong.get(who) ?? []).filter(t => now - t < WHILE);
  return {
    left: () => MOST - recent().length,
    failed: () => { if (wrong.size > 5000) for (const [k, ts] of wrong) if (ts.every(t => now - t >= WHILE)) wrong.delete(k); wrong.set(who, [...recent(), now]); },
    clear: () => { wrong.delete(who); },
  };
}
/** The scheduler proves itself with CRON_SECRET, which the host sends along. */
export const cronOk = (header: string | null, env: NodeJS.ProcessEnv = process.env) => (env.CRON_SECRET ?? '').length >= 16 && !!header && same(header, `Bearer ${env.CRON_SECRET}`);
/** Who put something new into the database says so with a signed time, `Signed 1767225600000.…`. It holds for five minutes, so an old one is of no use to anybody. */
export function senderOk(header: string | null, key: string, now = Date.now()): boolean {
  const [, at, sig] = /^Signed (\d{13})\.([\w-]{86})$/.exec(header ?? '') ?? [];
  if (!key || !at || Math.abs(now - Number(at)) > 5 * 60_000) return false;
  try { return verify(null, Buffer.from(`show new ${at}`), createPublicKey({ key: Buffer.from(key, 'base64'), format: 'der', type: 'spki' }), Buffer.from(sig, 'base64url')); } catch { return false; }
}
/** Where to go after signing in: a page of this site, never another address. */
export const localPath = (p: unknown) => (typeof p === 'string' && /^\/(?![/\\])[^\s\\]*$/.test(p) ? p : '/');

/** A request that changes something must come from this site's own pages. The browser says so itself, which also holds when another site passes the visit on; older ones only name the site they came from. */
export function sameOrigin(h: Headers): boolean {
  const from = h.get('sec-fetch-site');
  if (from) return from === 'same-origin';
  const origin = h.get('origin');
  try { return !!origin && new URL(origin).host === (h.get('x-forwarded-host') ?? h.get('host')); } catch { return false; }
}
