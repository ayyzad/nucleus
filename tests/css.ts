import { readFileSync } from 'node:fs';

/** The stylesheets app/globals.css pulls in, in order, by file name. */
export const sheets = [...readFileSync('app/globals.css', 'utf8').matchAll(/@import '\.\/styles\/([\w-]+\.css)'/g)].map(m => [m[1], readFileSync(`app/styles/${m[1]}`, 'utf8')] as const);
export const css = sheets.map(([, s]) => s).join('\n');
