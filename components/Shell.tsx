import Link from 'next/link';
import { NAME } from '@/lib/site';

/** Seven pieces that lock together. */
const PIECES = 'M0-50V0l-43.3 25M0 0l43.3 25M0-150v50l-43.3 25M0-100l43.3 25M0 50v50l-43.3 25M0 100l43.3 25M-86.6-100v50l-43.3 25M-86.6-50l43.3 25M86.6-100v50l-43.3 25M86.6-50l43.3 25M-86.6 0v50l-43.3 25M-86.6 50l43.3 25M86.6 0v50l-43.3 25M86.6 50l43.3 25';
const Logo = () => <svg viewBox="-160 -172.5 320 320" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="33" strokeLinecap="round" strokeLinejoin="round"><path d={PIECES} /></svg>;
export const Brand = ({ className, href }: { className: string; href: string }) => <Link className={className} href={href}><Logo /><div><b>{NAME[0]}</b><span>{NAME[1]}</span></div></Link>;

export function flipTheme() {
  const t = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  document.documentElement.dataset.theme = t;
  try { localStorage.setItem('nucleus.theme', t); } catch { /* storage blocked */ }
}
