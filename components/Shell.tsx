'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Autocomplete } from '@base-ui/react/autocomplete';
import { Dialog } from '@base-ui/react/dialog';
import { Drawer } from '@base-ui/react/drawer';
import { fmtDate } from '@/lib/format';
import { adminNav, type NavItem } from '@/lib/nav';
import { HINT } from '@/lib/updates/session';
import { Pick, Press, Tip, TipPopup } from './controls';
import { useInd, type SearchItem } from './ctx';
import { FocusMark, Icon, KindMark } from './ui';

const Logo = () => (
  <svg viewBox="0 0 32 32" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6">
    <circle cx="16" cy="16" r="14" /><circle cx="16" cy="16" r="10" stroke="var(--accent)" strokeWidth="2.4" /><circle cx="16" cy="16" r="6.5" /><circle cx="16" cy="16" r="2.8" fill="var(--accent)" stroke="none" />
  </svg>
);

export function Shell({ nav, industries, children }: { nav: { group: string; items: NavItem[] }[]; industries: { slug: string; sector: string }[]; children: ReactNode }) {
  const { name, sector, slug, base, home, asOf, focus, sample } = useInd();
  // the server knows the home page by its longer address
  const at = usePathname(), path = at === '/' ? base : at;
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
  const flipTheme = () => {
    const t = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = t;
    try { localStorage.setItem('nucleus.theme', t); } catch { /* storage blocked */ }
  };
  // pages are the same for everyone, so the browser adds the admin links itself. A plain cookie says to; it opens nothing
  const [owner, setOwner] = useState(false), inside = path === `${base}/admin` || path.startsWith(`${base}/admin/`), groups = owner || inside ? [...nav.slice(0, -1), adminNav(slug), ...nav.slice(-1)] : nav;
  useEffect(() => { setOwner(document.cookie.split('; ').includes(`${HINT}=1`)); }, [path]);
  const on = (href: string) => (href === home ? path === base : href === `${base}/admin` ? path === href : path === href || path.startsWith(`${href}/`));
  const brand = <Link className="brand" href={home}><Logo /><div><b>{name}</b><span>{sector} industry map</span></div></Link>;

  const menu = <>
    {brand}
    {industries.length > 1 && <Pick className="switch" label="Industry" value={slug} onChange={to => to && router.push(`/${to}`)} options={industries.map(i => [i.slug, i.sector])} />}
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
      <Dialog.Root open={find} onOpenChange={setFind}><Dialog.Portal><Dialog.Backdrop className="scrim" /><Dialog.Popup className="cmd" aria-label="Search"><Command close={() => setFind(false)} /></Dialog.Popup></Dialog.Portal></Dialog.Root>
      <TipPopup />
    </div>
  );
}

function score(i: SearchItem, q: string): number {
  const n = i.name.toLowerCase(), t = i.ticker?.toLowerCase();
  if (t === q || n === q) return 100;
  if (n.startsWith(q)) return 80;
  if (t?.startsWith(q)) return 70;
  if (n.split(/[\s(/-]+/).some(w => w.startsWith(q))) return 60;
  if (n.includes(q)) return 40;
  return q.split(/\s+/).every(w => n.includes(w) || i.hint.toLowerCase().includes(w)) ? 20 : 0;
}

function Command({ close }: { close: () => void }) {
  const { base } = useInd();
  const router = useRouter();
  const [items, setItems] = useState<SearchItem[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [q, setQ] = useState('');
  useEffect(() => {
    fetch(`${base}/search-index`).then(r => (r.ok ? r.json() : Promise.reject(new Error(String(r.status))))).then(setItems).catch(() => setFailed(true));
  }, [base]);
  const hits = useMemo(() => {
    if (!items) return [];
    const s = q.trim().toLowerCase();
    if (!s) return items.filter(i => i.focus || i.hint === 'Page').sort((a, b) => b.deg - a.deg).slice(0, 12);
    return items.map(i => ({ i, s: score(i, s) })).filter(x => x.s).sort((a, b) => b.s - a.s || b.i.deg - a.i.deg).slice(0, 30).map(x => x.i);
  }, [items, q]);
  return (
    <Autocomplete.Root inline open items={hits} filteredItems={hits} mode="none" value={q} onValueChange={(v, e) => { if (e.reason === 'input-change') setQ(v); }} itemToStringValue={(i: SearchItem) => i.name} autoHighlight="always" keepHighlight>
      <Autocomplete.Input autoFocus aria-label="Search" placeholder="Company, ticker, person, plant or topic" />
      <Autocomplete.Empty><p className="empty">{failed ? 'Search could not load. Check your connection and reopen it.' : items ? 'No match. Try a ticker or a shorter word.' : 'Loading…'}</p></Autocomplete.Empty>
      <Autocomplete.List className="cmd-list">{(i: SearchItem) => <Autocomplete.Item key={i.id} value={i} className="cmd-one" onClick={() => { router.push(i.href); close(); }}>{i.kind ? <KindMark kind={i.kind} /> : <span className="k" />}<span className="nm">{i.name}</span>{i.ticker && <span className="tick">{i.ticker}</span>}{i.focus && <FocusMark />}<span className="t">{i.hint}</span></Autocomplete.Item>}</Autocomplete.List>
    </Autocomplete.Root>
  );
}
