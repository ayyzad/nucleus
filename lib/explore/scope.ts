/** Where the reader is: which theme is open and how items are shown. Every link on a page is made here, so the theme stays open from one item to the next. */
import { DESK } from '@/lib/nav';
import type { Explore, Item } from './model';

export type ViewName = 'explore' | 'map' | 'page';
export interface Scope { x: Explore; theme?: string; view: ViewName }
type Params = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export function scope(x: Explore, params: Params, theme?: string): Scope {
  const t = theme ?? one(params.theme), v = one(params.view);
  return { x, theme: x.themes.some(o => o.id === t) ? t : undefined, view: v === 'map' || v === 'page' ? v : 'explore' };
}
/** An address inside the research. `path` may bring a question mark of its own. */
export function to(path: string, theme?: string, view: ViewName = 'explore') {
  const [at, had] = path.split('?'), q = new URLSearchParams(had);
  if (theme && !at.startsWith('themes/')) q.set('theme', theme);
  if (view !== 'explore') q.set('view', view);
  return `${DESK}${at ? `/${at}` : ''}${q.size ? `?${q}` : ''}`;
}
/** Opens an item. A link followed in the map stays in the map; everywhere else it opens in Explore. */
export const go = (s: Scope, i: Pick<Item, 'path'> | string, view?: ViewName) => to(typeof i === 'string' ? i : i.path, s.theme, view ?? (s.view === 'map' ? 'map' : 'explore'));
