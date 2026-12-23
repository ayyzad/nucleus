/** Every distance between things is a step on the scale in app/styles/tokens.css. */
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { css as all } from './css';

const css = all.replace(/\/\*[\s\S]*?\*\//g, '');
const line = (s: string, at: number) => s.slice(0, at).split('\n').length;

test('the stylesheet spaces things only with the scale', () => {
  const steps = new Set([...css.matchAll(/(--sp-\d+):/g)].map(m => m[1])), bad: string[] = [];
  for (const m of css.matchAll(/(?<![\w-])(?:margin|padding|gap|row-gap|column-gap)(?:-[a-z]+)*\s*:\s*([^;}]+)/g)) {
    for (const [name] of m[1].matchAll(/--sp-\d+/g)) if (!steps.has(name)) bad.push(`${name} is not a step`);
    // 1px and 2px draw rules, not space; the rest is a step, a share of the screen, or nothing
    const rest = m[1].replace(/var\(--sp-\d+\)/g, '').match(/-?[\d.]+(?:px|rem|em|ch)/g) ?? [];
    if (rest.some(x => !/^-?[12]px$/.test(x))) bad.push(m[0].trim());
  }
  assert.deepEqual(bad, [], 'Use var(--sp-1) to var(--sp-7)');
});

test('no component sets its own spacing', () => {
  const bad: string[] = [];
  for (const dir of ['app', 'components']) for (const f of readdirSync(dir, { recursive: true, encoding: 'utf8' }).filter(x => x.endsWith('.tsx'))) {
    const s = readFileSync(join(dir, f), 'utf8');
    for (const m of s.matchAll(/style=\{\{[^}]*?\b(?:margin|padding|gap|rowGap|columnGap)\w*\s*:/g)) bad.push(`${dir}/${f}:${line(s, m.index)}`);
  }
  assert.deepEqual(bad, [], 'Put it in app/styles, or use a layout component from components/layout.tsx');
});
