import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { css, sheets } from './css';

test('globals.css lists every stylesheet and holds no rules itself', () => {
  assert.deepEqual(sheets.map(([f]) => f).sort(), readdirSync('app/styles').sort());
  assert.ok(!readFileSync('app/globals.css', 'utf8').includes('{'));
});

test('a class gets its look in one file, so two pages cannot restyle each other', () => {
  const home = new Map<string, Set<string>>();
  for (const [file, text] of sheets) {
    // what changes on a narrow screen may sit elsewhere, so @media blocks are left out
    const plain = text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/@media[^{]*\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/g, '');
    for (const [, group] of plain.matchAll(/([^{}]+)\{[^{}]*\}/g))
      for (const [, name] of group.replace(/\([^()]*(?:\([^()]*\)[^()]*)*\)/g, '').matchAll(/(?:^|,)\s*\.([\w-]+)\s*(?=,|$)/g)) home.set(name, (home.get(name) ?? new Set()).add(file));
  }
  assert.ok(home.size > 100);
  assert.deepEqual([...home].filter(([, f]) => f.size > 1).map(([n, f]) => `.${n}: ${[...f].join(', ')}`), []);
});

test('every constant a rule asks for exists', () => {
  const set = new Set([...css.matchAll(/(--[\w-]+)\s*:/g)].map(m => m[1]));
  const own = /^--(sp|t|z|font|line|surface|text|accent|scrim)\b/;
  assert.deepEqual([...new Set([...css.matchAll(/var\((--[\w-]+)\)/g)].map(m => m[1]))].filter(n => own.test(n) && !set.has(n)), []);
});
