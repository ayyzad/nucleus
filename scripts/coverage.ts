/**
 * npm run coverage                     how complete the data is, and who is missing
 * npm run coverage -- file.json        add lists, totals, verdicts or marks (the shape of picks.coverage)
 * npm run coverage -- --todo           what is still to be looked for, as JSON
 */
import './env';
import { readFileSync } from 'node:fs';
import { getIndustry, industries } from '@/industries';
import { join, type Coverage } from '@/industries/types';
import { compare, finder, merge, lines, nameKey, rubric, totals } from '@/lib/coverage';
import { getModel } from '@/lib/model';
import { ChangesetError } from '@/lib/updates/apply';
import { closePools } from '@/lib/updates/pg';
import { save } from '@/lib/updates/save';
import { getStore } from '@/lib/updates/store';

const args = process.argv.slice(2), files = args.filter((a, i) => !a.startsWith('--') && args[i - 1] !== '--industry');
const slug = args.includes('--industry') ? args[args.indexOf('--industry') + 1] : industries[0].slug, ind = getIndustry(slug);
if (!ind) { console.error(`No industry called ${slug}.`); process.exit(2); }
const store = getStore(), model = async () => getModel(join(ind, await store.read(ind)));
for (const f of files) {
  const add = JSON.parse(readFileSync(f, 'utf8')) as Partial<Coverage>, find = finder(await model(), { ...(await store.read(ind)).picks.coverage?.verdicts, ...add.verdicts });
  // a list keeps the count of names that were new when it was first read: neither in the data nor on a list read before it
  const before = (await store.read(ind)).picks.coverage?.lists ?? [], had = new Map(before.map(l => [l.id, l.fresh])), met = new Set(before.flatMap(l => l.names.map(nameKey)));
  add.lists?.forEach(l => { l.names = [...new Set(l.names)]; l.fresh = had.get(l.id) ?? l.names.filter(n => !find(n).entity && !met.has(nameKey(n))).length; l.names.forEach(n => met.add(nameKey(n))); });
  try { await save(store, ind, { picks: old => ({ ...old, coverage: merge(old.coverage, add) }), origin: 'research', message: `Coverage: ${f}`.slice(0, 200) }); console.log(`${f}: saved`); }
  catch (e) { if (!(e instanceof ChangesetError)) throw e; console.error(`${f}: not saved\n${e.problems.map(p => `  ${p}`).join('\n')}`); process.exitCode = 1; }
}
const m = await model(), rows = rubric(m), c = compare(m);
if (args.includes('--todo')) console.log(JSON.stringify(rows.filter(r => r.todo).map(r => ({ id: r.id, name: m.get(r.id).name, step: r.step, missing: r.cells.filter(x => x.mark === 'todo').map(x => x.id) }))));
else {
  console.log(`${rows.filter(r => r.done).length} of ${rows.length} companies complete, ${rows.filter(r => r.at).length} searched, ${rows.reduce((s, r) => s + r.todo, 0)} items not checked`);
  console.log(`${c.names} names on ${c.lists.length} lists, ${c.missing.length} not in the data and undecided, ${c.decided} left out on purpose`);
  totals(m).forEach(t => console.log(`${t.total.what} (${t.total.year}): ${t.pct.toFixed(1)}% held by companies on file${t.missing.length ? `; missing ${t.missing.map(x => `${x.name} ${x.pct.toFixed(1)}%`).join(', ')}` : ''}`));
  const l = lines(m), loose = l.filter(x => x.state === 'open');
  console.log(`Supply lines: ${l.filter(x => x.state === 'whole').length} of ${l.length} named at every step, ${l.filter(x => x.state === 'explained').length} stop short with a reason on file, ${loose.length} stop short with none`);
  loose.forEach(x => console.log(`  ${m.get(x.id).name}: no ${x.links.filter(k => k.mark === 'todo').map(k => k.step).join(', ')}; look at ${x.stops.filter(s => !s.why).map(s => `${m.get(s.id).name} (${s.side === 'back' ? 'suppliers' : 'customers'})`).join(', ')}`));
}
await closePools();
