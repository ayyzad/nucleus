/** Runs before every page. Your own data is private unless PUBLIC_SITE=1; the sample is open. The admin pages always ask for the password. */
import { NextResponse, type NextRequest } from 'next/server';
import { homeOf, industries } from '@/industries';
import { COOKIE, isAdmin, readNeedsPassword, tokenOk } from '@/lib/updates/auth';

export function proxy(req: NextRequest) {
  const { pathname, search } = req.nextUrl;
  // the scheduler has a secret of its own, which its route checks
  if ((!readNeedsPassword() && !isAdmin(pathname)) || pathname === '/login' || pathname === '/api/login' || pathname.startsWith('/api/cron/') || tokenOk(req.cookies.get(COOKIE)?.value)) return home(req);
  if (pathname.startsWith('/api/')) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 });
  const to = new URL('/login', req.url);
  if (pathname !== '/') to.searchParams.set('next', pathname + search);
  return NextResponse.redirect(to);
}
/** One industry: `/` shows its overview, and the longer address leads there. */
function home(req: NextRequest) {
  const { pathname, search } = req.nextUrl, only = `/${industries[0].slug}`;
  if (homeOf(industries[0].slug) !== '/') return NextResponse.next();
  if (pathname === '/') return NextResponse.rewrite(new URL(only + search, req.url));
  return pathname === only ? NextResponse.redirect(new URL(`/${search}`, req.url)) : NextResponse.next();
}
export const config = { matcher: ['/((?!_next/static|_next/image|icon.svg).*)'] };
