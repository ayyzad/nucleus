/** npm run validate: the sample, the example and the data in use, each against its schemas, then references, counts and picks. Also runs before every build. */
import './env';
import { getIndustry } from '@/industries';
import type { Dataset } from '@/industries/types';
import { readFileSync, readdirSync } from 'node:fs';
import { ChangesetError } from '@/lib/updates/apply';
import { dbDown } from '@/lib/updates/api-errors';
import { parseDataset, problemsIn } from '@/lib/updates/gate';
import { closePools } from '@/lib/updates/pg';
import { getStore } from '@/lib/updates/store';

let bad = 0;
const report = (name: string, d: Dataset | null, problems: string[]) => {
  const c = d?.kb.meta.counts;
  console.log(`${problems.length ? 'FAIL' : 'ok  '}  ${name}${c ? `: ${c.entities} entities, ${c.relationships} links, ${c.sources} sources, as of ${d.kb.meta.as_of}` : ''}`);
  problems.slice(0, 40).forEach(p => console.log(`      ${p}`));
  if (problems.length > 40) console.log(`      …and ${problems.length - 40} more`);
  bad += problems.length;
};
for (const f of ['sample', 'examples'].flatMap(dir => readdirSync(dir).filter(x => x.endsWith('.json')).map(x => `${dir}/${x}`))) {
  try { report(f, parseDataset(JSON.parse(readFileSync(f, 'utf8')), getIndustry).data, []); }
  catch (e) { if (!(e instanceof ChangesetError)) throw e; report(f, null, e.problems); }
}
const store = getStore();
try {
  const held = (await store.list()).filter(h => !h.sample);
  for (const h of held) {
    const ind = getIndustry(h.industry);
    if (!ind) { console.log(`skip  ${h.industry}: there is data for it, but no config in /industries`); continue; }
    const d = await store.read(ind);
    report(`${store.where === 'database' ? 'database' : 'data'}/${ind.slug}`, d, problemsIn(ind, d));
  }
  if (!held.length && store.where === 'database') console.log('note  the database is empty. Load your data on the set-up page or with npm run db -- load');
} catch (e) {
  // a build must not depend on the database being awake
  if (!dbDown(e)) throw e;
  console.log(`note  the database did not answer, so its data was not checked: ${(e as Error).message}`);
}
await closePools();
process.exitCode = bad ? 1 : 0;
