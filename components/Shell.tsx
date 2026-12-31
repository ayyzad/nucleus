'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import { Dialog } from '@base-ui/react/dialog';
import { Drawer } from '@base-ui/react/drawer';
import { fmtDate } from '@/lib/format';
import { adminNav, DESK, type NavItem } from '@/lib/nav';
import { NAME } from '@/lib/site';
import { HINT } from '@/lib/updates/session';
import { Choose, Press, Tip, TipPopup } from './controls';
import { useInd } from './ctx';
import { Command } from './Search';
import { FocusMark, Icon } from './ui';

/** Seven pieces that lock together. */
const PIECES = 'M0-50V0l-43.3 25M0 0l43.3 25M0-150v50l-43.3 25M0-100l43.3 25M0 50v50l-43.3 25M0 100l43.3 25M-86.6-100v50l-43.3 25M-86.6-50l43.3 25M86.6-100v50l-43.3 25M86.6-50l43.3 25M-86.6 0v50l-43.3 25M-86.6 50l43.3 25M86.6 0v50l-43.3 25M86.6 50l43.3 25';
const Logo = () => <svg viewBox="-160 -172.5 320 320" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="33" strokeLinecap="round" strokeLinejoin="round"><path d={PIECES} /></svg>;
export const Brand = ({ className, href }: { className: string; href: string }) => <Link className={className} href={href}><Logo /><div><b>{NAME[0]}</b><span>{NAME[1]}</span></div></Link>;

export function flipTheme() {
  const t = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  document.documentElement.dataset.theme = t;
  try { localStorage.setItem('nucleus.theme', t); } catch { /* storage blocked */ }
}

export function Shell({ nav, industries, research, children }: { nav: { group: string; items: NavItem[] }[]; industries: { slug: string; sector: string }[]; /** Who sees the way to all research: everyone once there is some, before that only whoever is signed in. */ research: 'open' | 'owner'; children: ReactNode }) {
  const { slug, base, asOf, focus, sample } = useInd();
  const path = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [find, setFind] = useState(false);
  // a graph in full screen opens with the menu out of the way, whatever was chosen for the other pages
  const whole = path === `${base}/network`;
  const [saved, setSaved] = useState(false), [wide, setWide] = useState(false), slim = whole ? !wide : saved;
  useEffect(() => { setSaved(document.documentElement.dataset.rail === 'slim'); }, []);
  useEffect(() => { setOpen(false); setWide(false); }, [path]);
  const flipRail = () => {
    if (whole) { setWide(!wide); return; }
    setSaved(!saved);
    if (saved) delete document.documentElement.dataset.rail; else document.documentElement.dataset.rail = 'slim';
    try { localStorage.setItem('nucleus.rail', saved ? 'wide' : 'slim'); } catch { /* storage blocked */ }
  };
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const typing = (e.target as HTMLElement).closest('input, textarea');
      if ((e.key === 'k' && (e.metaKey || e.ctrlKey)) || (e.key === '/' && !typing)) { e.preventDefault(); setFind(true); }
    };
    const ask = () => setFind(true);
    window.addEventListener('keydown', key); window.addEventListener('nucleus:find', ask);
    return () => { window.removeEventListener('keydown', key); window.removeEventListener('nucleus:find', ask); };
  }, []);
  // pages are the same for everyone, so the browser adds the admin links itself. A plain cookie says to; it opens nothing
  const [owner, setOwner] = useState(false), inside = path === `${base}/admin` || path.startsWith(`${base}/admin/`), at = base === DESK ? nav.length : nav.length - 1, groups = owner || inside ? [...nav.slice(0, at), adminNav(slug), ...nav.slice(at)] : nav;
  useEffect(() => { setOwner(document.cookie.split('; ').includes(`${HINT}=1`)); }, [path]);
  const on = (href: string) => (href === base || href === `${base}/admin` ? path === href : path === href || path.startsWith(`${href}/`));
  const brand = <Brand className="brand" href="/" />;
  const areas = [...(research === 'open' || owner || base === DESK ? [[DESK.slice(1), 'All research'] as [string, string]] : []), ...industries.map(i => [i.slug, i.sector] as [string, string])];

  const menu = <>
    {brand}
    {areas.length > 1 && <Choose className="seg switch" label="Part of the site" value={slug} onChange={to => router.push(`/${to}`)} options={areas} />}
    <div className="rail-row"><Press className="find" aria-label="Search" onClick={() => { setOpen(false); setFind(true); }}><Icon name="search" /><span>Search</span><kbd>/</kbd></Press><Tip as={Press} className="icon-btn rail-flip" aria-label={slim ? 'Show the menu' : 'Minimize the menu'} text={slim ? 'Show the menu' : 'Minimize the menu'} aria-expanded={!slim} onClick={flipRail}><Icon name="panel" /></Tip></div>
    <nav aria-label="Main">
      {groups.map(g => (
        <div key={g.group}><div className="grp">{g.group}</div>
          {g.items.map(i => <Link key={i.href} href={i.href} aria-current={on(i.href) ? 'page' : undefined}>{i.label}{focus && i.href === `${base}/${focus.slug}` && <FocusMark />}</Link>)}
        </div>
      ))}
    </nav>
    <div className="rail-foot"><span>Data as of {fmtDate(asOf)}</span><Tip as={Press} className="icon-btn" aria-label="Switch between dark and light" text="Dark or light" onClick={flipTheme}><Icon name="theme" /></Tip></div>
  </>;

  return (
    <div className={`app${whole ? ` whole${slim ? ' slim' : ''}` : ''}`}>
      <Drawer.Root open={open} onOpenChange={setOpen} swipeDirection="left">
        <header className="topbar">
          {brand}
          <Press className="icon-btn" aria-label="Search" onClick={() => setFind(true)}><Icon name="search" /></Press>
          <Drawer.Trigger className="icon-btn" aria-label="Menu"><Icon name="menu" /></Drawer.Trigger>
        </header>
        <Drawer.Portal><Drawer.Backdrop className="scrim" /><Drawer.Viewport className="rail-at"><Drawer.Popup className="rail" aria-label="Menu">{menu}</Drawer.Popup></Drawer.Viewport></Drawer.Portal>
      </Drawer.Root>
      <aside className="rail side">{menu}</aside>
      <main className="main">{sample && <p className="sample">Sample data. Every name and number here is made up. <Link className="link" href="https://github.com/ayyzad/nucleus#readme">Use your own</Link></p>}{children}</main>
      <Dialog.Root open={find} onOpenChange={setFind}><Dialog.Portal><Dialog.Backdrop className="scrim" /><Dialog.Popup className="cmd" aria-label="Search"><Command areas={areas} close={() => setFind(false)} /></Dialog.Popup></Dialog.Portal></Dialog.Root>
      <TipPopup />
    </div>
  );
}
