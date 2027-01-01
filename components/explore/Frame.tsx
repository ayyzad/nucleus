'use client';
/** The frame of the research pages: every kind of item on the left, the themes across the top, and the ways to look at an item on the right. */
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Dialog } from '@base-ui/react/dialog';
import { Drawer } from '@base-ui/react/drawer';
import { Menu } from '@base-ui/react/menu';
import { Press, Tip, TipPopup } from '@/components/controls';
import { useInd } from '@/components/ctx';
import { Command } from '@/components/Search';
import { Brand, flipTheme } from '@/components/Shell';
import { Icon } from '@/components/ui';
import { fmtDate } from '@/lib/format';
import type { IconName } from '@/lib/explore/icons';
import type { Tab } from '@/lib/explore/menu';
import { to, type ViewName } from '@/lib/explore/scope';
import { adminNav, DESK, SHELVES, type NavItem } from '@/lib/nav';
import { HINT } from '@/lib/updates/session';
import { Tell } from './Belongs';
import { cx, Ico, Sprite } from './parts';

export interface MenuItem { kind: string; path: string; label: string; icon: IconName; /** How many there are, in all and by theme. */ n: Record<string, number> }
export interface FrameProps { menu: MenuItem[]; themes: Tab[]; areas: [string, string][]; /** Whether there is a brief to read. */ briefs?: boolean; /** Industries with a database of their own. */ industries: [string, string][]; /** The pages of the industry being read. */ pages?: NavItem[]; children: ReactNode }

/** Pages that show one item, and so have a map and a page besides Explore. */
const ONE = /^\/(entities|ideas|leads|beliefs|facts|forecasts|dates)\/[^/]+$/;

const NONE = new URLSearchParams();
export function Frame(p: FrameProps) { return <Inside {...p} params={useSearchParams()} />; }
/** The same frame around the pages of one industry. Those are kept between visits, so they can't ask what stands behind the question mark. */
export function IndustryFrame(p: FrameProps & { pages: NavItem[] }) { return <Inside {...p} params={NONE} />; }

function Inside({ menu, themes, areas, briefs, industries, pages, params, children }: FrameProps & { params: Pick<URLSearchParams, 'get' | 'has'> }) {
  const { slug, base, sample, asOf } = useInd(), url = usePathname(), path = pages ? url : url.slice(DESK.length) || '/';
  const [open, setOpen] = useState(false), [find, setFind] = useState(false), [owner, setOwner] = useState(false);
  const onTheme = path.match(/^\/themes\/([^/]+)$/)?.[1], theme = pages ? slug : onTheme ?? params.get('theme') ?? undefined, view = params.get('view') ?? 'explore', list = menu.find(i => path === `/${i.path}` && i.kind !== 'theme');
  useEffect(() => { setOpen(false); }, [path]);
  /** A map can fill the whole screen. It stays so while the reader goes from one map to the next. */
  const [full, setFull] = useState(false), map = (pages ? [`${base}/network`, `${base}/map`].includes(path) : path === '/network') || view === 'map' && (ONE.test(path) || path === '/' || !!onTheme);
  const fill = (on: boolean) => { setFull(on); if (on) document.documentElement.requestFullscreen?.().catch(() => {}); else if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); };
  useEffect(() => { if (full && !map) fill(false); }, [full, map]);
  useEffect(() => {
    if (!full) return;
    const gone = () => { if (!document.fullscreenElement) setFull(false); }, key = (e: KeyboardEvent) => { if (e.key === 'Escape' && !document.fullscreenElement) setFull(false); };
    document.addEventListener('fullscreenchange', gone); window.addEventListener('keydown', key);
    return () => { document.removeEventListener('fullscreenchange', gone); window.removeEventListener('keydown', key); };
  }, [full]);
  useEffect(() => { setOwner(document.cookie.split('; ').includes(`${HINT}=1`)); }, [path]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => { const typing = (e.target as HTMLElement).closest('input, textarea'); if ((e.key === 'k' && (e.metaKey || e.ctrlKey)) || (e.key === '/' && !typing)) { e.preventDefault(); setFind(true); } };
    const ask = () => setFind(true);
    window.addEventListener('keydown', key); window.addEventListener('nucleus:find', ask);
    return () => { window.removeEventListener('keydown', key); window.removeEventListener('nucleus:find', ask); };
  }, []);
  const broad = themes.find(t => t.id === theme || t.in.some(o => o.id === theme)), known = (pages ? undefined : broad?.in.find(o => o.id === theme)) ?? broad, shown = themes.filter(t => t.top || t === broad);
  // a page about one thing is never "All": it lights the theme that thing belongs to, unless the reader came by way of another
  const [home, setHome] = useState<string>(), about = ONE.test(path) || params.has('about') || params.has('cause'), lit = broad ?? (about ? themes.find(t => t.id === home || t.in.some(o => o.id === home)) : undefined);
  const bar = useRef<HTMLElement>(null);
  useEffect(() => { const b = bar.current, a = b?.querySelector('[aria-current]'); if (b && a) b.scrollLeft += a.getBoundingClientRect().left - b.getBoundingClientRect().left - (b.clientWidth - a.clientWidth) / 2; }, [lit?.id]);
  const row = useRef<HTMLElement>(null), on = (href: string) => (href === base || href === `${base}/admin` ? path === href : path === href || path.startsWith(`${href}/`));
  useEffect(() => { const b = row.current, a = b?.querySelector('[aria-current]'); if (b && a) b.scrollLeft += a.getBoundingClientRect().left - b.getBoundingClientRect().left - (b.clientWidth - a.clientWidth) / 2; }, [path]);
  const at = (p: string) => (path === `/${p}` ? 'page' as const : p === 'briefs' && path.startsWith('/briefs/') || p === 'library' && SHELVES.includes(path.split('/')[1]) ? 'true' as const : undefined);
  const entry = (href: string, label: string, icon: IconName, p: string, more: { n?: number; kind?: string } = {}) => (
    <Link key={p} href={href} aria-current={at(p)} data-kind={more.kind} className={more.n === 0 ? 'none' : undefined}><Ico n={icon} />{label}{more.n !== undefined && <span className="n">{more.n.toLocaleString('en-US')}</span>}</Link>
  );
  // the menu counts one theme only while the reader stands in it. The pages of an industry light a theme but can't be read without it, so there it counts everything
  const only = pages ? undefined : known, one = (i: MenuItem) => entry(to(i.path, i.kind === 'theme' ? undefined : only?.id), i.label, i.icon, i.path, { n: i.n[i.kind === 'theme' ? '' : only?.id ?? ''] ?? 0, kind: i.kind });
  const free = list ? to(list.path) : path === '/network' ? to('network') : onTheme || path === '/' ? DESK : to(path.slice(1), undefined, view as ViewName);
  const brand = <Brand className="x-brand" href={DESK} />;
  const side = <>
    {brand}
    <Press className="x-find" onClick={() => { setOpen(false); setFind(true); }}><Ico n="search" />Search<kbd>/</kbd></Press>
    <nav aria-label="Main">
      {only && <Link className="x-sole" href={free} aria-label={`Showing only ${only.name}. Show all`}><span>Showing only</span><u>Show all</u><b>{only.name}</b></Link>}
      <div>{briefs && entry(to('briefs'), 'Briefs', 'brief', 'briefs')}{menu.filter(i => i.kind !== 'forecast').map(one)}</div>
      <div>{menu.filter(i => i.kind === 'forecast').map(one)}{entry(to('library'), 'Library', 'library', 'library')}</div>
      <div>{entry(to('network', only?.id), 'Whole map', 'map', 'network')}{industries.map(([s, name]) => <Link key={s} href={`/${s}/supply-chain`} aria-current={pages && s === slug ? 'true' : undefined}><Ico n="chain" />{name} supply chain</Link>)}{entry(to('how-it-works'), 'How This All Works', 'help', 'how-it-works')}</div>
    </nav>
    <div className="x-menu-b">{pages && <p>Data as of {fmtDate(asOf)}</p>}{(owner || on(`${base}/admin`)) && adminNav(slug).map(i => <Link key={i.href} href={i.href} aria-current={on(i.href) ? 'page' : undefined}><Ico n="pen" />{i.label}</Link>)}<Press onClick={flipTheme}><Ico n="sun" />Dark or light</Press></div>
  </>;
  /** The same list under another theme, or else the page of the theme. */
  const tab = (id?: string) => (list ? to(list.path, id) : path === '/network' ? to('network', id) : id ? to(`themes/${id}`) : DESK);
  const views = ONE.test(path) ? (['explore', 'map', 'page'] as const) : path === '/' || onTheme ? (['explore', 'map'] as const) : [], here = path.slice(1);
  const LOOK = { explore: ['vexplore', 'Explore'], map: ['vmap', 'Map'], page: ['vpage', 'Page'] } as const;
  return (
    <div className={cx('x-app', pages && 'x-ind', full && 'full')}>
      <Sprite />
      <aside className="x-menu side">{side}</aside>
      <div>
        <Drawer.Root open={open} onOpenChange={setOpen} swipeDirection="left">
          <header className="x-phone">{brand}<Press aria-label="Search" onClick={() => setFind(true)}><Ico n="search" /></Press><Drawer.Trigger aria-label="Menu"><Icon name="menu" /></Drawer.Trigger></header>
          <Drawer.Portal><Drawer.Backdrop className="scrim" /><Drawer.Viewport className="x-menu-at"><Drawer.Popup className="x-menu" aria-label="Menu">{side}</Drawer.Popup></Drawer.Viewport></Drawer.Portal>
        </Drawer.Root>
        <header className="x-bar-t">
          <nav className="x-themes" ref={bar} aria-label="Themes">
            <Link href={tab()} aria-current={!known && !about && path !== '/themes' ? 'true' : undefined}>All</Link>
            {shown.map(t => <Link key={t.id} href={tab(t.id)} aria-current={t === lit ? 'true' : undefined}>{t.name}</Link>)}
          </nav>
          {map && <Tip as={Press} className="x-full" text={full ? 'Leave full screen' : 'Full screen'} aria-label={full ? 'Leave full screen' : 'Full screen'} onClick={() => fill(!full)}><Ico n={full ? 'vsmall' : 'vfull'} /></Tip>}
          {views.length > 0 && <nav className="x-views" aria-label="Ways to look at it">{views.map(v => <Tip key={v} href={to(here, onTheme ? undefined : known?.id, v)} text={LOOK[v][1]} aria-label={LOOK[v][1]} aria-current={v === view ? 'true' : undefined}><Ico n={LOOK[v][0]} /></Tip>)}</nav>}
        </header>
        {pages ? <div className="x-inner">
          <nav className="x-row2" ref={row} aria-label="Pages">{pages.filter(i => !i.more || on(i.href)).map(i => <Link key={i.href} href={i.href} aria-current={on(i.href) ? 'page' : undefined}>{i.label}</Link>)}</nav>
          <Menu.Root><Menu.Trigger className="x-row2-more">More<Icon name="more" /></Menu.Trigger><Menu.Portal><Menu.Positioner className="pick-at" sideOffset={4} align="end"><Menu.Popup className="x-row2-l">{pages.filter(i => i.more).map(i => <Menu.LinkItem key={i.href} closeOnClick render={<Link href={i.href} />} aria-current={on(i.href) ? 'page' : undefined}>{i.label}</Menu.LinkItem>)}</Menu.Popup></Menu.Positioner></Menu.Portal></Menu.Root>
        </div> : !!broad?.in.length && <nav className="x-inner" aria-label={`Themes in ${broad.name}`}>{broad.in.map(t => <Link key={t.id} href={tab(t.id)} aria-current={t === known ? 'true' : undefined}>{t.name}</Link>)}</nav>}
        <main className={cx('x-main')}>{sample && <p className="sample">Sample data. Every name and number here is made up. <Link className="link" href="https://github.com/ayyzad/nucleus#readme">Use your own</Link></p>}<Tell value={setHome}>{children}</Tell></main>
      </div>
      <Dialog.Root open={find} onOpenChange={setFind}><Dialog.Portal><Dialog.Backdrop className="scrim" /><Dialog.Popup className="cmd" aria-label="Search"><Command areas={areas} close={() => setFind(false)} /></Dialog.Popup></Dialog.Portal></Dialog.Root>
      <TipPopup />
    </div>
  );
}
