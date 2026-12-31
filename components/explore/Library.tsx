/** The pages that are not items themselves: figures, headlines, methods and longer reads. */
import Link from 'next/link';
import type { ReactNode } from 'react';
import type { DeskModel } from '@/lib/desk/model';
import { shelves } from '@/lib/explore/shelf';
import { to, type Scope } from '@/lib/explore/scope';
import { day, plural } from './build';
import { Counts, Hero } from './Item';
import { Bands, share } from './Page';
import { Head, Ico, Panel, Row } from './parts';

export interface Area { path: string; name: string; about: string; holds: { name: string; right?: string | number }[]; right: string }
export function Library({ s, areas }: { s: Scope; /** Parts of the site about one industry. */ areas: Area[] }) {
  const all = shelves(s.x.d), dated = all.filter(b => b.on).sort((a, b) => b.on!.localeCompare(a.on!)).slice(0, 4);
  const boxes = [...all.map(b => ({ icon: b.icon, name: b.name, about: b.about, right: plural(b.n, b.one, b.many), href: to(b.path), holds: b.holds })), ...areas.map(a => ({ icon: 'truck' as const, name: a.name, about: a.about, right: a.right, href: a.path, holds: a.holds }))];
  return (
    <div className="x-grid" data-kind="library">
      <Hero icon="library" word="Library" title="What stands behind the research" about="Figures, headlines, methods and longer reads. They feed the items in the menu, and each has its own page." boxes={[]} sum="Last updated" mark="date">
        <Counts list={dated.map(b => ({ icon: b.icon, label: b.name, n: day(s.x, b.on!), href: to(b.path) }))} />
      </Hero>
      <Bands rows={share(boxes, 3).map(row => <Row key={row[0].name} cols={row.map(() => 1)}>{row.map(b => (
        <Panel key={b.name}><Head mark={b.icon} title={b.name} note={b.about} right={b.right} open={b.href} /><ul className="x-shelf">{b.holds.map((h, n) => <li key={n}><span>{h.name}</span>{h.right !== undefined && <b>{h.right}</b>}</li>)}</ul></Panel>))}</Row>)} />
    </div>
  );
}

/** The top of one of those pages, with the way back. */
export function Top({ m, at, title, crumb, children }: { m: DeskModel; /** Its address in the Library. */ at: string; title?: string; crumb?: ReactNode; children?: ReactNode }) {
  const shelf = shelves(m.d).find(b => b.path === at), name = shelf?.name ?? title;
  return (
    <header className="x-lib">
      <div className="x-kind"><Ico n={shelf?.icon ?? 'library'} /><Link href={to('library')} prefetch={false}>Library</Link>{title && title !== name && <><span aria-hidden="true">/</span>{<Link href={to(at)} prefetch={false}>{name}</Link>}</>}{crumb && <span className="x-side">{crumb}</span>}</div>
      <div className="x-title"><h1>{title ?? name}</h1>{children && <p>{children}</p>}</div>
    </header>
  );
}
