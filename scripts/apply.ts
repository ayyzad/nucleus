/**
 * npm run apply -- change.json                 check a change and save it
 * npm run apply -- change.json --dry-run       only check it
 * The file has the same shape the Ask page proposes: see CHANGE_SCHEMA in lib/updates/proposal.ts.
 */
import './env';
import { readFileSync } from 'node:fs';
import { getIndustry, industries } from '@/industries';
import { ChangesetError } from '@/lib/updates/apply';
import { parseChangeset } from '@/lib/updates/proposal';
import { checkQuotes } from '@/lib/updates/quotes';
import { dryRun, save } from '@/lib/updates/save';
import { closePools } from '@/lib/updates/pg';
import { getStore } from '@/lib/updates/store';

const args = process.argv.slice(2), files = args.filter((a, i) => !a.startsWith('--') && args[i - 1] !== '--industry');
const slug = args.includes('--industry') ? args[args.indexOf('--industry') + 1] : industries[0].slug, ind = getIndustry(slug);
if (!files.length || !ind) { console.error(ind ? 'Usage: npm run apply -- change.json [--dry-run] [--industry nuclear]' : `No industry called ${slug}.`); process.exit(2); }
const store = getStore();
for (const f of files) {
  try {
    const cs = parseChangeset(JSON.parse(readFileSync(f, 'utf8')));
    cs.sources = await checkQuotes(cs.sources);
    const tally = (k: string) => cs.sources.filter(s => s.check === k).length;
    console.log(`${f}: ${cs.sources.length} sources, ${tally('found')} quotes found on the page, ${tally('unread')} pages a program could not read, ${tally('missing')} quotes missing`);
    const out = args.includes('--dry-run') ? dryRun(ind, await store.read(ind), cs, 'research', new Date().toISOString()) : (await save(store, ind, { change: cs, origin: 'research' })).applied!;
    out.notes.forEach(n => console.log(`  note: ${n}`));
    console.log(`  ${args.includes('--dry-run') ? 'would save' : 'saved'}: ${out.entry.touched.entities.length} entities, ${out.entry.touched.links.length} links, ${out.entry.touched.sources.length} new sources`);
  } catch (e) {
    if (!(e instanceof ChangesetError)) throw e;
    console.error(`${f}: not saved\n${e.problems.map(p => `  ${p}`).join('\n')}`); process.exitCode = 1;
  }
}
await closePools();
