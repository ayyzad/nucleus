/** Which side of its dot each name goes on. */
import type { GNode } from '@/lib/types';
import type { FlowNode } from './nodes';

export const labelScale = (zoom: number) => Math.min(5, Math.max(.7, 1 / Math.max(zoom, .1)));

export const SIDES = ['b', 't', 'r', 'l'] as const;
export type Side = (typeof SIDES)[number];
/**
 * Where each dot's name fits at this zoom, most connected first: below, above, right or left of the dot.
 * Names never cover each other; the biggest may cover a dot if there is no free side.
 *
 * With `lift`, the names to pick out come first and everything else keeps the side it has in `rest`, or goes if it is in the way.
 * The name under the pointer never moves: if it did, the pointer would be off it, it would move back, and the page would flash.
 */
export function fitLabels(nodes: FlowNode[], zoom: number, lift?: { at: string; side?: Side; near: Set<string>; rest: Map<string, Side> }): Map<string, Side> {
  const k = labelScale(zoom), out = new Map<string, Side>();
  const rank = (n: FlowNode) => (!lift ? 0 : n.id === lift.at ? 0 : !lift.near.has(n.id) ? 3 : lift.rest.has(n.id) ? 1 : 2);
  const dots = nodes.filter(n => n.type === 'dot').sort((a, b) => rank(a) - rank(b) || (b.width ?? 0) - (a.width ?? 0));
  const spots = dots.map(n => [n.position.x, n.position.y, n.position.x + (n.width ?? 0), n.position.y + (n.height ?? 0)]), kept: number[][] = [];
  const marks = lift ? spots.filter((_, i) => rank(dots[i]) < 3) : spots;
  const from = Math.min(...spots.map(b => b[0])) - 80 * k, to = Math.max(...spots.map(b => b[2])) + 80 * k; // past this the canvas cuts it off
  dots.forEach((n, i) => {
    const g = (n.data as { n: GNode }).n, [x0, y0, x1, y1] = spots[i], r = rank(n), was = lift?.rest.get(n.id);
    if (r === 3 && !was) return;
    const w = ((g.short.length + (g.ticker ? g.ticker.length + 1 : 0)) * 6.6 + 6) * k, h = 17 * k, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    const at: Record<Side, number[]> = {
      b: [cx - w / 2, y1 + 5, cx + w / 2, y1 + 5 + h], t: [cx - w / 2, y0 - 5 - h, cx + w / 2, y0 - 5],
      r: [x1 + 7, cy - h / 2, x1 + 7 + w, cy + h / 2], l: [x0 - 7 - w, cy - h / 2, x0 - 7, cy + h / 2],
    };
    const free = (s: Side, over: number[][]) => at[s][0] >= from && at[s][2] <= to && !over.some(b => b[0] < at[s][2] && b[2] > at[s][0] && b[1] < at[s][3] && b[3] > at[s][1]);
    const any = () => SIDES.find(s => free(s, kept) && free(s, marks)) ?? (i < 16 ? SIDES.find(s => free(s, kept)) : undefined);
    const side = lift && !r ? lift.side ?? was ?? any() : was && free(was, kept) ? was : r === 3 ? undefined : any();
    if (side) { kept.push(at[side]); out.set(n.id, side); }
  });
  return out;
}
