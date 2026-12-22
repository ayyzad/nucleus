'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { fmtDate } from '@/lib/format';
import type { NavItem } from '@/lib/nav';
import { useInd, type SearchItem } from './ctx';
import { FocusMark, Icon, KindMark } from './ui';

const Logo = () => (
  <svg viewBox="0 0 32 32" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6">
    <circle cx="16" cy="16" r="14" /><circle cx="16" cy="16" r="10" stroke="var(--accent)" strokeWidth="2.4" /><circle cx="16" cy="16" r="6.5" /><circle cx="16" cy="16" r="2.8" fill="var(--accent)" stroke="none" />
  </svg>
);

export function Shell({ nav, industries, children }: { nav: { group: string; items: NavItem[] }[]; industries: { slug: string; sector: string }[]; children: ReactNode }) {
  const { name, sector, slug, base, asOf, focus, sample } = useInd();
  const path = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [find, setFind] = useState(false);
  useEffect(() => setOpen(false), [path]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const typing = (e.target as HTMLElement).closest('input, textarea, select');
      if ((e.key === 'k' && (e.metaKey || e.ctrlKey)) || (e.key === '/' && !typing)) { e.preventDefault(); setFind(true); }
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, []);
  const flipTheme = () => {
    const t = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = t;
    try { localStorage.setItem('nucleus.theme', t); } catch { /* storage blocked */ }
  };
  const on = (href: string) => (href === base ? path === base : path === href || path.startsWith(`${href}/`));
  const brand = <Link className="brand" href={base}><Logo /><div><b>{name}</b><span>{sector} supply chain</span></div></Link>;

  return (
    <div className="app">
      <header className="topbar">
        {brand}
        <button className="icon-btn" aria-label="Search" onClick={() => setFind(true)}><Icon name="search" /></button>
        <button className="icon-btn" aria-label="Menu" aria-expanded={open} onClick={() => setOpen(true)}><Icon name="menu" /></button>
      </header>
      {open && <button className="scrim" aria-label="Close menu" onClick={() => setOpen(false)} />}
      <aside className={`rail${open ? ' open' : ''}`}>
        {brand}
        {industries.length > 1 && <select className="inp" style={{ margin: '12px 12px 0' }} aria-label="Industry" value={slug} onChange={e => router.push(`/${e.target.value}`)}>{industries.map(i => <option key={i.slug} value={i.slug}>{i.sector}</option>)}</select>}
        <button className="find" onClick={() => setFind(true)}><Icon name="search" />Search<kbd>/</kbd></button>
        <nav aria-label="Main">
          {nav.map(g => (
            <div key={g.group}><div className="grp">{g.group}</div>
              {g.items.map(i => <Link key={i.href} href={i.href} aria-current={on(i.href) ? 'page' : undefined}>{i.label}{focus && i.href === `${base}/${focus.slug}` && <FocusMark />}</Link>)}
            </div>
          ))}
        </nav>
        <div className="rail-foot"><span>Data as of {fmtDate(asOf)}</span><button className="icon-btn" aria-label="Switch between dark and light" title="Dark or light" onClick={flipTheme}><Icon name="theme" /></button></div>
      </aside>
      <main className="main">{sample && <p className="sample">Sample data. Every name and number here is made up. <Link className="link" href="/setup">Use your own</Link></p>}{children}</main>
      {find && <Command close={() => setFind(false)} />}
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
  const [at, setAt] = useState(0);
  const list = useRef<HTMLUListElement>(null);
  useEffect(() => {
    fetch(`${base}/search-index`).then(r => (r.ok ? r.json() : Promise.reject(new Error(String(r.status))))).then(setItems).catch(() => setFailed(true));
    const prev = document.activeElement as HTMLElement | null;
    return () => prev?.focus?.();
  }, [base]);
  const hits = useMemo(() => {
    if (!items) return [];
    const s = q.trim().toLowerCase();
    if (!s) return items.filter(i => i.focus || i.hint === 'Page').sort((a, b) => b.deg - a.deg).slice(0, 12);
    return items.map(i => ({ i, s: score(i, s) })).filter(x => x.s).sort((a, b) => b.s - a.s || b.i.deg - a.i.deg).slice(0, 30).map(x => x.i);
  }, [items, q]);
  useEffect(() => { list.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' }); }, [at]);
  const go = (i?: SearchItem) => { if (i) { router.push(i.href); close(); } };
  return (
    <div className="cmd-bg" onMouseDown={e => { if (e.target === e.currentTarget) close(); }}>
      <div className="cmd" role="dialog" aria-modal="true" aria-label="Search">
        <input autoFocus role="combobox" aria-expanded="true" aria-controls="cmd-list" aria-activedescendant={hits[at] ? `cmd-${at}` : undefined} placeholder="Company, ticker, person, plant or topic" value={q}
          onChange={e => { setQ(e.target.value); setAt(0); }}
          onKeyDown={e => {
            if (e.key === 'Escape') close();
            else if (e.key === 'ArrowDown') { e.preventDefault(); setAt(Math.min(at + 1, hits.length - 1)); }
            else if (e.key === 'ArrowUp') { e.preventDefault(); setAt(Math.max(at - 1, 0)); }
            else if (e.key === 'Enter') go(hits[at]);
            else if (e.key === 'Tab') e.preventDefault();
          }} />
        <ul id="cmd-list" role="listbox" ref={list}>
          {hits.map((i, n) => <li key={i.id} role="presentation"><button id={`cmd-${n}`} role="option" aria-selected={n === at} tabIndex={-1} onMouseMove={() => { if (n !== at) setAt(n); }} onClick={() => go(i)}>{i.kind ? <KindMark kind={i.kind} /> : <span className="k" />}<span className="nm">{i.name}</span>{i.ticker && <span className="tick">{i.ticker}</span>}{i.focus && <FocusMark />}<span className="t">{i.hint}</span></button></li>)}
          {!hits.length && <li className="empty">{failed ? 'Search could not load. Check your connection and reopen it.' : items ? 'No match. Try a ticker or a shorter word.' : 'Loading…'}</li>}
        </ul>
      </div>
    </div>
  );
}
