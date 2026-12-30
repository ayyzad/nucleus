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
    { group: 'Keep current', items: [{ href: `${b}/updates`, label: 'Updates' }] },
    { group: 'Reference', items: [
      { href: `${b}/entities`, label: 'All entities' }, { href: `${b}/people`, label: 'People' }, { href: `${b}/links`, label: 'Links' }, { href: `${b}/metrics`, label: 'Metrics' },
      { href: `${b}/research`, label: 'Open questions' }, { href: `${b}/coverage`, label: 'Coverage' }, { href: `${b}/sources`, label: 'Sources' }, { href: `${b}/model`, label: 'Data model' },
    ] },
  ];
}
/** The part of the site that is not about one industry. */
export const DESK = '/research';
export function deskNav({ programs, reports }: { programs: { id: string; name: string }[]; reports: unknown[] }): { group: string; items: NavItem[] }[] {
  const b = DESK;
  return [
    { group: 'Now', items: [
      { href: b, label: 'Overview' }, { href: `${b}/ideas`, label: 'Ideas' }, { href: `${b}/needs`, label: 'Topics' }, { href: `${b}/dates`, label: 'Dates ahead' }, { href: `${b}/news`, label: 'News' }, { href: `${b}/numbers`, label: 'Numbers' },
    ] },
    { group: 'Check', items: [
      { href: `${b}/market`, label: 'Us and the market' }, { href: `${b}/forecasts`, label: 'Others’ forecasts' }, { href: `${b}/track-record`, label: 'Track record' }, { href: `${b}/studies`, label: 'Tests' }, { href: `${b}/methods`, label: 'Methods' }, { href: `${b}/videos`, label: 'Videos' },
    ] },
    { group: 'Look up', items: [
      { href: `${b}/entities`, label: 'Companies & topics' }, { href: `${b}/network`, label: 'Network' }, { href: `${b}/evidence`, label: 'Evidence' },
    ] },
    { group: 'Bigger picture', items: [...programs.map(p => ({ href: `${b}/programs/${p.id}`, label: p.name })), { href: `${b}/principles`, label: 'Principles & beliefs' }, ...(reports.length ? [{ href: `${b}/reports`, label: 'Reports' }] : [])] },
  ];
}
/** Shown once signed in. The pages check the password themselves; leaving them out of the menu is only tidiness. */
export const adminNav = (slug: string): { group: string; items: NavItem[] } => (`/${slug}` === DESK ? { group: 'Admin', items: [{ href: `${DESK}/admin`, label: 'Load research' }] } : { group: 'Admin', items: [{ href: `/${slug}/admin`, label: 'Review' }, { href: `/${slug}/admin/ask`, label: 'Ask' }] });
