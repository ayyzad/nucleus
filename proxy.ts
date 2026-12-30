/** Runs before every page. Your own data is private unless PUBLIC_SITE=1; the sample is open. The admin pages and your own research always ask for the password. */
import { NextResponse, type NextRequest } from 'next/server';
import { COOKIE, deskNeedsPassword, isAdmin, isDesk, readNeedsPassword, tokenOk } from '@/lib/updates/auth';

export function proxy(req: NextRequest) {
  const { pathname, search } = req.nextUrl;
  // the scheduler has a secret of its own, which its route checks
  if ((!readNeedsPassword() && !isAdmin(pathname) && !(isDesk(pathname) && deskNeedsPassword())) || pathname === '/login' || pathname === '/api/login' || pathname.startsWith('/api/cron/') || tokenOk(req.cookies.get(COOKIE)?.value)) return NextResponse.next();
  if (pathname.startsWith('/api/')) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 });
  const to = new URL('/login', req.url);
  if (pathname !== '/') to.searchParams.set('next', pathname + search);
  return NextResponse.redirect(to);
}
export const config = { matcher: ['/((?!_next/static|_next/image|icon.svg).*)'] };
