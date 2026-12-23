/**
 * Finds new pages, takes facts from them, checks each one and adds what passes. Needs EXA_API_KEY or FIRECRAWL_API_KEY, and a Claude key.
 *
 * npm run research                             one run for every industry you have data for
 * npm run research -- --dry                    the same, but only show what it would do. Nothing is saved
 * npm run research -- --search                 only show the searches and what they find. Uses no Claude
 * npm run research -- --about some_id,other_id search only for these, by id
 * npm run research -- --gaps                   search only for what the gap check found missing
 * npm run research -- --url https://…          read this page. Repeat it for more
 * Also: --pages 5, --budget 100 (US cents), --review (hold everything for you), --industry nuclear
 */
import './env';
import { getIndustry } from '@/industries';
import { join } from '@/industries/types';
import { liveDeps, research, researchMissing, researchSettings } from '@/lib/research/run';
import { liveSearch, queries } from '@/lib/research/search';
import { closePools } from '@/lib/updates/pg';
import { getStore, memoryStore } from '@/lib/updates/store';

const args = process.argv.slice(2), has = (f: string) => args.includes(f), all = (f: string) => args.flatMap((a, i) => (a === f && args[i + 1] ? [args[i + 1]] : [])), one = (f: string) => all(f)[0];
const stop = (msg: string): never => { console.error(msg); process.exit(2); };
const KNOWN = ['--dry', '--search', '--about', '--url', '--pages', '--budget', '--review', '--gaps', '--industry'], odd = args.find(a => a.startsWith('--') && !KNOWN.includes(a));
if (odd) stop(`There is no ${odd}. Use any of ${KNOWN.join(', ')}.`);
const whole = (f: string) => { const v = one(f); if (v === undefined) return undefined; if (!/^[1-9]\d{0,5}$/.test(v)) stop(`${f} needs a whole number.`); return Number(v); };
const urls = all('--url'), about = one('--about')?.split(',').map(s => s.trim()).filter(Boolean), pages = whole('--pages'), budget = whole('--budget'), dry = has('--dry'), missing = researchMissing();
if (missing && !urls.length) stop(missing);

const live = getStore(), no = await live.blocked();
if (no && !dry && !has('--search')) stop(`${no} Or add --dry to try it without saving.`);
let failed = 0;
for (const { industry } of await live.list()) {
  const ind = getIndustry(industry);
  if (!ind || (one('--industry') && one('--industry') !== industry)) continue;
  const data = await live.read(ind), unknown = about?.filter(id => !data.kb.entities.some(e => e.id === id)) ?? [];
  if (unknown.length) stop(`Not in the data: ${unknown.join(', ')}. Use the id from the end of the entry's address on the site.`);
  if (has('--search')) {
    for (const q of queries(join(ind, data), new Date().toISOString().slice(0, 10), { about, gaps: has('--gaps') })) { console.log(`\n${q.text}  (since ${q.since})`); (await liveSearch()!(q)).forEach(f => console.log(`  ${f.date ?? '          '}  ${f.title.slice(0, 90)}\n              ${f.url}`)); }
    continue;
  }
  const set = researchSettings(), r = await research(dry ? memoryStore(data) : live, ind, { ...liveDeps(), say: l => console.log(`  ${l}`) }, { ...set, cents: budget ?? set.cents, review: set.review || has('--review'), about, urls: urls.length ? urls : undefined, pages, gaps: has('--gaps') });
  for (const p of r.pages) {
    console.log(`\n${p.page.state.toUpperCase()}  ${p.page.title}\n  ${p.page.url}`);
    p.saved.forEach(f => console.log(`  + ${f}`));
    p.hold.forEach(h => { console.log(`  ? for you to decide: ${h.why.join(' ')}`); h.facts.forEach(f => console.log(`      ${f}`)); });
    p.out.forEach(x => console.log(`  - left out: ${x.text}\n      ${x.why}`));
    if (!p.saved.length && !p.hold.length && p.page.note) console.log(`  ${p.page.note}`);
  }
  console.log(`\n${ind.slug}: ${r.summary} AI cost $${r.usd.toFixed(2)}.${dry ? ' Nothing was saved.' : ''}`);
  r.errors.forEach(e => console.error(`  problem: ${e}`));
  failed += r.errors.length;
}
await closePools();
process.exitCode = failed ? 1 : 0;
