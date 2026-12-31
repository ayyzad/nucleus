/** What the frame of the research pages needs to know: how many items of each kind there are, in all and in each theme. */
import { inTheme, LISTS, type Explore } from './model';

export const menu = (x: Explore) => LISTS.map(l => ({ kind: l.kind, path: l.path, label: l.label, icon: l.icon, n: Object.fromEntries([['', l.kind === 'theme' && x.broad.length ? x.broad.length : x.all[l.kind].length], ...x.all.theme.map(t => [t.id, x.all[l.kind].filter(i => inTheme(i, t.id)).length])]) as Record<string, number> }));

/** Eight themes fit across the top. The one about the whole economy is always there, the others are those with the most in them. */
const TOP = 8;
export interface Tab { id: string; name: string; top: boolean; /** The themes inside it. */ in: { id: string; name: string }[] }
/** The broad themes, each with those inside it. Without them, the themes themselves. */
export function tabs(x: Explore): Tab[] {
  if (x.broad.length) return x.broad.map(b => ({ id: b.id, name: b.name, top: true, in: x.themes.filter(t => t.in === b.id).map(({ id, name }) => ({ id, name })) }));
  const size = (id: string) => (['company', 'topic', 'idea', 'fact'] as const).reduce((n, k) => n + x.all[k].filter(i => inTheme(i, id)).length, 0);
  const always = x.themes.filter(t => t.id === 'economy' || t.id === 'nuclear').map(t => t.id), rest = x.themes.filter(t => !always.includes(t.id)).sort((a, b) => size(b.id) - size(a.id)).map(t => t.id), top = new Set([...always, ...rest].slice(0, TOP));
  return x.themes.map(t => ({ id: t.id, name: t.name, top: top.has(t.id), in: [] }));
}
