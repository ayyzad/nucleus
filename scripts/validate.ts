/** npm run validate: the sample, the example and the data in use, each against its schemas, then references, counts and picks. Also runs before every build. */
import './env';
import { getIndustry } from '@/industries';
import { join, type Dataset } from '@/industries/types';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { lines } from '@/lib/coverage';
import { merged, parseDesk } from '@/lib/desk/check';
import { getModel } from '@/lib/model';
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
for (const f of ['sample/desk/research.json', 'data/desk/research.json'].filter(f => existsSync(f))) {
  let wrong: string[] = [];
  try { merged(null, parseDesk(JSON.parse(readFileSync(f, 'utf8')))); } catch (e) { if (!(e instanceof ChangesetError)) throw e; wrong = e.problems; }
  report(f, null, wrong);
}
const store = getStore();
// every deployment would otherwise take the whole database out once more, and saves are checked when they are made
if (process.env.VERCEL) console.log('note  the database was not read, because this is a deployment');
else try {
  const held = (await store.list()).filter(h => !h.sample);
  for (const h of held) {
    const ind = getIndustry(h.industry);
    if (!ind) { console.log(`skip  ${h.industry}: there is data for it, but no config in /industries`); continue; }
    const d = await store.read(ind);
    const wrong = problemsIn(ind, d); report(`${store.where === 'database' ? 'database' : 'data'}/${ind.slug}`, d, wrong);
    // a gap in what is known is not an error, but it is never passed over in silence
    const loose = wrong.length ? [] : lines(getModel(join(ind, d))).filter(l => l.state === 'open');
    if (loose.length) console.log(`note  ${loose.length} supply lines stop short with no reason on file: ${loose.slice(0, 8).map(l => l.id).join(', ')}${loose.length > 8 ? ' and more' : ''}. See npm run coverage`);
  }
  if (!held.length && store.where === 'database') console.log('note  the database is empty. Load your data with npm run db -- load');
} catch (e) {
  // a build must not depend on the database being awake
  if (!dbDown(e)) throw e;
  console.log(`note  the database did not answer, so its data was not checked: ${(e as Error).message}`);
}
await closePools();
process.exitCode = bad ? 1 : 0;
