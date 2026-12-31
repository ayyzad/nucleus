/** How the boxes of a map share the height of the window. */
import type { IconName, MarkName } from './icons';
import type { Group } from './model';

/** One group of links. Rows are plain names where the title says how they are linked, and else each row says it. */
export interface Box { id: string; tone: Group; mark: IconName | MarkName; title: string; n: number; href?: string; rows: { icon: IconName; name: string; href: string; right?: string; leg?: { say: string; i: { icon: IconName; name: string; href?: string }; past?: boolean; more: number } }[] }

/** Heights as in the styles: a heading, a plain row, a row that says how it is linked, and the room around plain rows. */
export const HEAD = 40, KIND = 48, EDGE = 20, GAP = 16;
const LINE = 32, LEG = 60, PAD = 12;
/** The most rows a box ever shows. */
export const ROWS = 10;
export const tall = (b: Box, n: number) => 2 + (n ? HEAD + (b.rows[0].leg ? n * LEG - 1 : PAD + n * LINE) : HEAD - 1);

/** How many rows each box of a column shows. The longest one gives up a row first, and a box goes without rows only when nothing else is left to give. */
export function fit(boxes: Box[], room: number): number[] {
  const n = boxes.map(b => Math.min(b.rows.length, ROWS)), sum = () => boxes.reduce((s, b, k) => s + tall(b, n[k]), 0) + GAP * (boxes.length - 1);
  for (const least of [1, 0]) while (sum() > room) {
    let at = -1;
    boxes.forEach((b, k) => { if (n[k] > least && (at < 0 || tall(b, n[k]) >= tall(boxes[at], n[at]))) at = k; });
    if (at < 0) break;
    n[at]--;
  }
  return n;
}
/** Each group goes to the side that is still shorter. A long group counts as a middling one, because it will be cut to fit. */
export function split(boxes: Box[]): [Box[], Box[]] {
  const out: [Box[], Box[]] = [[], []], high = [0, 0];
  for (const b of boxes) { const at = high[0] <= high[1] ? 0 : 1; out[at].push(b); high[at] += tall(b, Math.min(b.rows.length, 3)) + GAP; }
  return out;
}
