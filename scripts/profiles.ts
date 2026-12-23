/** npm run profiles -- file.json   add or replace the careers shown on people's pages (the shape of picks.profiles) */
import './env';
import { readFileSync } from 'node:fs';
import { getIndustry, industries } from '@/industries';
import type { Picks } from '@/industries/types';
import { ChangesetError } from '@/lib/updates/apply';
import { closePools } from '@/lib/updates/pg';
import { save } from '@/lib/updates/save';
import { getStore } from '@/lib/updates/store';

const args = process.argv.slice(2), at = args.indexOf('--industry'), slug = at < 0 ? industries[0].slug : args[at + 1], ind = getIndustry(slug), file = args.find((a, i) => !a.startsWith('--') && (at < 0 || i !== at + 1));
if (!ind || !file) { console.error(ind ? 'Name a file.' : `No industry called ${slug}.`); process.exit(2); }
const add = JSON.parse(readFileSync(file, 'utf8')) as NonNullable<Picks['profiles']>;
try { await save(getStore(), ind, { picks: old => ({ ...old, profiles: { ...old.profiles, ...add } }), origin: 'research', message: `Profiles: ${file}`.slice(0, 200) }); console.log(`${Object.keys(add).length} profiles saved`); }
catch (e) { if (!(e instanceof ChangesetError)) throw e; console.error(e.problems.join('\n')); process.exitCode = 1; }
await closePools();
