/**
 * npm run check                    run the checks that are due, for every industry
 * npm run check -- --force         run all of them now, and open every source page
 * npm run check -- filings dates   run only these
 */
import './env';
import { getIndustry } from '@/industries';
import { CHECKS } from '@/lib/updates/checks';
import { runAndSave } from '@/lib/updates/run';
import { closePools } from '@/lib/updates/pg';
import { getStore } from '@/lib/updates/store';

const args = process.argv.slice(2), force = args.includes('--force'), only = args.filter(a => !a.startsWith('--'));
const wrong = only.filter(o => !CHECKS.some(c => c.id === o));
if (wrong.length) { console.error(`No check called ${wrong.join(', ')}. There are: ${CHECKS.map(c => c.id).join(', ')}.`); process.exit(2); }
const store = getStore(), no = await store.blocked();
if (no) { console.error(no); process.exit(2); }
let failed = 0;
for (const { industry } of await store.list()) {
  const ind = getIndustry(industry);
  if (!ind) continue;
  const all = force || only.length > 0, r = await runAndSave(store, ind, { force: all, all, only });
  console.log(`${ind.slug}:${r.ran.length ? '' : ' nothing due'}`);
  r.ran.forEach(x => console.log(`  ${x.ok ? 'ok  ' : 'FAIL'}  ${x.check.padEnd(9)} ${x.ok ? `${x.found} new${x.note ? `. ${x.note}` : ''}` : x.error}`));
  r.changes.forEach(c => console.log(`  saved ${c.title}: ${c.fields.map(f => `${f.entity} ${f.from ?? 'none'} to ${f.to}`).join(', ')}`));
  failed += r.failed.length;
}
await closePools();
process.exitCode = failed ? 1 : 0;
