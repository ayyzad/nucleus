import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import { css } from './css';

const read = (dir: string) => readdirSync(dir, { recursive: true, encoding: 'utf8' }).filter(f => f.endsWith('.tsx')).map(f => [`${dir}/${f}`, readFileSync(`${dir}/${f}`, 'utf8')] as const);
const files = [...read('app'), ...read('components')];
const find = (re: RegExp, skip = '') => files.filter(([f]) => f !== skip).flatMap(([f, s]) => s.split('\n').flatMap((l, i) => (re.test(l) ? [`${f}:${i + 1}`] : [])));

test('every control comes from Base UI, by way of components/controls.tsx', () => {
  assert.deepEqual(find(/<(button|input|select|textarea|details|summary|datalist|fieldset|dialog)\b/, 'components/controls.tsx'), []);
});

test('hover text is a Tip, not the browser’s own title', () => {
  // a title on a capitalised component is a heading it draws, not hover text
  const bad = files.flatMap(([f, s]) => [...s.matchAll(/<([a-z][\w]*|Link|Tip|Press|Toggle)\b[^<>]*?\stitle=/g)].map(x => `${f}: ${x[0].slice(0, 60)}`));
  assert.deepEqual(bad, []);
});

test('text uses the type scale: one size per job, and nothing in between', () => {
  // names inside a graph are drawn on a canvas that zooms, so they have sizes of their own
  const graph = /\.(particle|frame|card-n|dot-n|e-l|flow\b)/, sizes = css.replace(/\/\*[\s\S]*?\*\//g, '').split('\n').filter(l => !l.trim().startsWith('--t-') && !graph.test(l));
  assert.deepEqual(sizes.filter(l => /font(-size)?:[^;}]*(?<!\/)\b\d+(\.\d+)?(px|em|rem)\b/.test(l)).map(l => l.trim().slice(0, 90)), []);
  assert.deepEqual([...css.matchAll(/font(?:-size)?:[^;}]*var\((--t-[\w-]+)\)/g)].map(x => x[1]).filter(t => !['--t-title', '--t-key', '--t-section', '--t-card', '--t-row', '--t-body', '--t-detail'].includes(t)), []);
  assert.deepEqual(find(/font(Size|Weight)\s*:/), []);
});

test('names and lines in a graph never fade one by one: a thousand fades at once turn the page black', () => {
  const each = css.split('\n').filter(l => /^\s*(\.flow[^{]*)?\.(card-n|dot-n|e|is-hl|is-over)\b[^{]*\{/.test(l));
  assert.ok(each.length > 2); assert.deepEqual(each.filter(l => /transition|will-change/.test(l)), []);
});

test('every table is components/Table.tsx, so every row is one line that opens', () => {
  const own = files.filter(([f]) => !f.endsWith('components/Table.tsx'));
  assert.deepEqual(own.filter(([, t]) => /<table[\s>]/.test(t)).map(([f]) => f), []);
  // a heading over a group of rows is the one plain row allowed, and the note that a table is empty
  assert.deepEqual(own.flatMap(([f, t]) => [...t.matchAll(/<tr(?=[\s>])[^>]*>(?!<th colSpan|<td colSpan)/g)].map(m => `${f}: ${m[0]}`)), []);
});

test('every admin page checks the password itself and is never kept for the next visitor', () => {
  const pages = ['app/admin/page.tsx', 'app/[industry]/admin/page.tsx', 'app/[industry]/admin/ask/page.tsx', 'app/research/admin/page.tsx'].map(f => readFileSync(f, 'utf8'));
  for (const p of pages) { assert.match(p, /await ownerOnly\(/); assert.match(p, /dynamic = 'force-dynamic'/); }
  // what waits for a decision and what was asked stay behind the password
  assert.deepEqual(files.filter(([f, s]) => f.startsWith('app/') && !f.includes('/admin/') && /\binbox\b|\banalyses\b|<Research\b|SavedAnswers/.test(s)).map(([f]) => f), []);
});
