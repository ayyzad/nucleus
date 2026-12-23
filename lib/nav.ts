import type { IndustryConfig } from '@/industries/types';

export interface NavItem { href: string; label: string }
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
    { group: 'Keep current', items: [{ href: `${b}/ask`, label: 'Ask' }, { href: `${b}/updates`, label: 'Updates' }] },
    { group: 'Reference', items: [
      { href: `${b}/entities`, label: 'All entities' }, { href: `${b}/people`, label: 'People' }, { href: `${b}/links`, label: 'Links' }, { href: `${b}/metrics`, label: 'Metrics' },
      { href: `${b}/research`, label: 'Open questions' }, { href: `${b}/coverage`, label: 'Coverage' }, { href: `${b}/sources`, label: 'Sources' }, { href: `${b}/model`, label: 'Data model' },
    ] },
  ];
}
