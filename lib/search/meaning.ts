/**
 * What a piece of text means, as a direction in space: texts about the same thing point the same way, whatever words they use.
 * The model is a plain list of words with numbers (see scripts/search-model.ts), so it runs on the site itself in well under
 * a millisecond. No outside service sees a search, and a search costs nothing.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

export const DIMS = 256;
interface Model { row: Map<string, number>; step: Float32Array; four: Uint8Array }
let model: Model | undefined;
function open(): Model {
  if (model) return model;
  const at = (f: string) => join(process.cwd(), 'lib', 'search', 'model', f), words = readFileSync(at('words.txt'), 'utf8').split('\n'), file = readFileSync(at('vectors.bin'));
  return model = { row: new Map(words.map((w, i) => [w, i])), step: Float32Array.from(words, (_, i) => file.readFloatLE(i * 4)), four: file.subarray(words.length * 4) };
}

/** Lower case, without accents. */
export const plain = (s: string) => s.toLowerCase().normalize('NFD').replace(/\p{Mn}/gu, '');
/** A word the model has whole, not only in pieces. */
export const isWord = (w: string) => open().row.has(plain(w));

/** The rows of a word, or of the longest pieces it is made of. None if a part of it is unknown. */
function pieces(w: string, { row }: Model): number[] {
  const out: number[] = [];
  for (let i = 0; i < w.length;) {
    let end = w.length, r: number | undefined;
    while (end > i && (r = row.get((i ? '##' : '') + w.slice(i, end))) === undefined) end--;
    if (r === undefined) return [];
    out.push(r); i = end;
  }
  return out;
}

/** The direction of a text, of length one. All zeros if it holds nothing the model knows. */
export function meaning(text: string): Float32Array {
  const m = open(), v = new Float32Array(DIMS), half = DIMS / 2;
  for (const w of plain(text).match(/[\p{L}\p{N}]+|[^\s\p{L}\p{N}]/gu) ?? []) if (w.length <= 100) for (const r of pieces(w, m)) {
    for (let i = 0; i < half; i++) { const b = m.four[r * half + i]; v[2 * i] += ((b & 15) - 8) * m.step[r]; v[2 * i + 1] += ((b >> 4) - 8) * m.step[r]; }
  }
  const long = Math.hypot(...v) || 1;
  return v.map(x => x / long);
}
export const alike = (a: Float32Array, b: Float32Array) => { let s = 0; for (let i = 0; i < DIMS; i++) s += a[i] * b[i]; return s; };
