/**
 * Makes the two files that let search understand meaning, from the open model potion-base-32M by Minish Lab (MIT).
 *   npm run search-model -- <folder with model.safetensors and tokenizer.json>
 * The model is a list of words, each with a direction in space. Words of similar meaning point the same way. Only the first
 * 256 of its 512 numbers are kept, at 16 steps each: a sixteenth of the size, and just as good in our test.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DIMS } from '@/lib/search/meaning';

const from = process.argv[2];
if (!from) { console.error('Say which folder holds model.safetensors and tokenizer.json.'); process.exit(1); }
const file = readFileSync(join(from, 'model.safetensors')), head = Number(file.readBigUInt64LE(0)), { embeddings: e } = JSON.parse(file.subarray(8, 8 + head).toString('utf8'));
const [rows, wide] = e.shape as [number, number], at = 8 + head + e.data_offsets[0];
if (e.dtype !== 'F32') throw new Error(`Expected F32 and found ${e.dtype}`);
const words = Object.entries(JSON.parse(readFileSync(join(from, 'tokenizer.json'), 'utf8')).model.vocab as Record<string, number>).sort((a, b) => a[1] - b[1]).map(([w]) => w);
if (words.length !== rows) throw new Error('The words and the numbers do not belong together');

const out = Buffer.alloc(rows * (4 + DIMS / 2));
for (let r = 0; r < rows; r++) {
  const v = Array.from({ length: DIMS }, (_, i) => file.readFloatLE(at + (r * wide + i) * 4));
  // a few numbers are much larger than the rest. Cutting those off keeps the steps fine enough for the others
  const step = Math.max(Math.sqrt(v.reduce((s, x) => s + x * x, 0) / DIMS) * 2.7 / 7, 1e-9), four = v.map(x => Math.max(-7, Math.min(7, Math.round(x / step))) + 8);
  out.writeFloatLE(step, r * 4);
  for (let i = 0; i < DIMS; i += 2) out[rows * 4 + (r * DIMS + i) / 2] = four[i] | (four[i + 1] << 4);
}
writeFileSync('lib/search/model/words.txt', words.join('\n'));
writeFileSync('lib/search/model/vectors.bin', out);
console.log(`${rows} words, ${(out.length / 1e6).toFixed(1)} MB`);
