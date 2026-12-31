/** What stands behind the linked research: figures, headlines, methods and longer reads. Each one keeps its own page, and the Library shows them side by side. */
import type { Desk } from '@/lib/desk/types';
import { clip } from './model';
import type { IconName, MarkName } from './icons';

export interface Shelf { path: string; icon: IconName | MarkName; name: string; about: string; /** How much there is on it. */ n: number; one: string; many: string; /** The last day something on it changed. */ on?: string; /** A few things on it. */ holds: { name: string; right?: string | number }[] }
const tally = (list: string[]) => [...list.reduce((m, x) => m.set(x, (m.get(x) ?? 0) + 1), new Map<string, number>())].sort((a, b) => b[1] - a[1]).map(([name, right]) => ({ name, right }));

/** Only what there is something on. */
export function shelves(d: Desk): Shelf[] {
  const last = (days: string[]) => days.reduce((a, b) => (a > b ? a : b), ''), { numbers: n, news, score, market, compass } = d;
  const days = [...news.days].sort((a, b) => b.on.localeCompare(a.on)), newest = days.find(x => x.top.length), figures = [...n.charts, ...n.tables];
  const differ = market.views.filter(v => v.price === 'more' || v.price === 'less'), picks = score?.picks.filter(p => p.group !== 'rejected') ?? [];
  const list: Shelf[] = [
    { path: 'numbers', icon: 'calculator', name: 'Numbers', about: 'Figures we keep up to date from public records', n: figures.length, one: 'chart or table', many: 'charts and tables', on: n.on, holds: figures.map(c => ({ name: c.title })) },
    { path: 'news', icon: 'news', name: 'Headlines', about: `Everything written about ${news.topic.toLowerCase()}, day by day`, n: news.days.length, one: 'day', many: 'days', on: days[0]?.on, holds: newest?.top.map(s => ({ name: s.title })) ?? [] },
    { path: 'market', icon: 'money', name: 'Us and the market', about: 'Where our research differs from analysts and the price', n: market.views.length, one: 'comparison', many: 'comparisons', on: last(market.outlooks.map(o => o.on)), holds: differ.map(v => ({ name: v.title, right: v.price === 'more' ? 'We expect more' : 'We expect less' })) },
    { path: 'track-record', icon: 'check', name: 'Track record', about: 'How our own picks turn out, against similar stocks', n: picks.length, one: 'pick', many: 'picks', on: score?.prices_to, holds: [...picks].sort((a, b) => b.on.localeCompare(a.on)).map(p => ({ name: p.name, right: p.ticker })) },
    { path: 'methods', icon: 'flask', name: 'Methods', about: 'Ways to work with market data, tested by us', n: d.methods.length, one: 'method', many: 'methods', holds: tally(d.methods.map(x => x.topic)) },
    { path: 'videos', icon: 'play', name: 'Videos', about: 'Short videos most of the methods come from', n: d.videos.length, one: 'video', many: 'videos', on: last(d.videos.map(v => v.on)), holds: tally(d.videos.map(v => v.topic)) },
    { path: 'principles', icon: 'key', name: 'Principles', about: 'They guide where we look, not what we buy', n: compass.principles.length, one: 'principle', many: 'principles', holds: compass.principles.map(p => ({ name: p.says })) },
    ...d.programs.map((p): Shelf => ({ path: `programs/${p.id}`, icon: 'cap', name: p.name, about: p.title, n: p.claims.length, one: 'claim checked', many: 'claims checked', on: p.on, holds: p.claims.map(c => ({ name: c.says })) })),
    { path: 'reports', icon: 'pen', name: 'Reports', about: 'The full pages behind this research. They open in a new tab', n: d.reports.length, one: 'page', many: 'pages', holds: d.reports.map(r => ({ name: r.title })) },
  ];
  return list.filter(s => s.n).map(s => ({ ...s, holds: s.holds.slice(0, 3).map(h => ({ ...h, name: clip(h.name, 80) })) }));
}
