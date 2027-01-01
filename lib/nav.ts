import type { IndustryConfig } from '@/industries/types';

export interface NavItem { href: string; label: string; /** Kept under More, so that the row of pages fits. */ more?: boolean }
export function nav(ind: IndustryConfig): { group: string; items: NavItem[] }[] {
  const b = `/${ind.slug}`;
  return [
    { group: 'Explore', items: [
      { href: b, label: 'Overview' },
      ...(ind.focus ? [{ href: `${b}/${ind.focus.slug}`, label: ind.focus.name }] : []),
      { href: `${b}/supply-chain`, label: 'Supply chain' }, { href: `${b}/topics`, label: 'Topics' }, { href: `${b}/topic-web`, label: 'Topic web' }, { href: `${b}/network`, label: 'Network' }, { href: `${b}/map`, label: 'Map' },
    ] },
    { group: 'Invest', items: [
      { href: `${b}/companies`, label: 'Ways to invest' }, { href: `${b}/capital`, label: 'Investors & deals' },
      { href: `${b}/events`, label: 'Events' }, { href: `${b}/watchlist`, label: 'Watchlist' },
    ] },
    { group: 'Keep current', items: [{ href: `${b}/updates`, label: 'Updates' }] },
    { group: 'Reference', items: [
      { href: `${b}/people`, label: 'People' }, { href: `${b}/research`, label: 'Open questions', more: true }, { href: `${b}/entities`, label: 'All entities', more: true }, { href: `${b}/links`, label: 'Links', more: true }, { href: `${b}/metrics`, label: 'Metrics', more: true },
      { href: `${b}/coverage`, label: 'Coverage', more: true }, { href: `${b}/sources`, label: 'Sources', more: true }, { href: `${b}/model`, label: 'Data model', more: true },
    ] },
  ];
}
/** The part of the site that is not about one industry. */
export const DESK = '/research';
/** The first part of the address of each page that the Library opens. */
export const SHELVES = ['numbers', 'news', 'methods', 'videos', 'track-record', 'market', 'principles', 'programs', 'reports'];
/** Shown once signed in. The pages check the password themselves; leaving them out of the menu is only tidiness. */
export const adminNav = (slug: string): NavItem[] => (`/${slug}` === DESK ? [{ href: `${DESK}/admin`, label: 'Load research' }] : [{ href: `/${slug}/admin`, label: 'Review' }, { href: `/${slug}/admin/ask`, label: 'Ask' }]);
