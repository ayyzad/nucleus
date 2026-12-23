/** Automatic research, from search results to saved facts. No network: search, pages and Claude are stand-ins. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { join } from '@/industries/types';
import { Spend, type AskClaude, type Verdict } from '@/lib/research/claude';
import { mentions, onFile } from '@/lib/research/context';
import { factsOf, statesFigure } from '@/lib/research/facts';
import { fromMarkdown, plainText } from '@/lib/research/page';
import { faults, sort } from '@/lib/research/rules';
import { decide, research, researchSettings, type Deps, type Options } from '@/lib/research/run';
import { queries, type Found } from '@/lib/research/search';
import { knownSite, relied, skipped, vetted } from '@/lib/research/sites';
import { applyChangeset } from '@/lib/updates/apply';
import { parseChangeset } from '@/lib/updates/proposal';
import { quoteInText } from '@/lib/updates/quotes';
import { openRouter, READER } from '@/lib/research/openrouter';
import { memoryStore } from '@/lib/updates/store';
import { config, sample as made } from './data';

/** The sample as if the research had never run, with a page of Larchmoor's own site on file: what it says there needs no second source. */
const sample = () => { const d = made(); Object.values(d.kb.sources)[0].url = 'https://larchmoornuclear.com/about'; return { ...d, inbox: { ...d.inbox, pages: [], held: [] } }; };

const TODAY = '2026-12-22', kb = sample().kb;
const TEXT = 'Larchmoor Nuclear raised $120 million in a Series A round led by Willowdusk Ventures. The round closed on December 9, 2026. Zed Sample has joined Larchmoor Nuclear as chief financial officer. Elm One made fuel for the first unit.';
const URL_ = 'https://larchmoornuclear.com/news/larchmoor', said = (quote: string, ref = 's1') => ({ ref, url: URL_, title: 'Larchmoor raises', publisher: 'Example', published_date: '2026-12-09', source_type: 'press_release', quote });
const ROUND = 'Larchmoor Nuclear raised $120 million in a Series A round led by Willowdusk Ventures. The round closed on December 9, 2026.', JOB = 'Zed Sample has joined Larchmoor Nuclear as chief financial officer.';
const deal = (over: object = {}) => ({
  title: 'Larchmoor raises a Series A', note: 'A new round and a new finance chief.', sources: [said(ROUND), said(JOB, 's2')],
  entities: [{ id: 'larchmoor_series_a', name: 'Larchmoor Series A', entity_type: 'financing_round', roles: ['financing_transaction'], financing_details: { issuer_entity_id: 'larchmoor', instrument_type: 'equity_round', round_stage: 'series_a', amount_usd: 120_000_000, post_money_valuation_usd: null }, sources: ['s1'] },
    { id: 'zed', name: 'Zed Sample', entity_type: 'person', roles: ['executive'], sources: ['s2'] }],
  links: [{ from: 'larchmoor', type: 'RAISED_FINANCING', to: 'larchmoor_series_a', confidence: 'high', sources: ['s1'] }, { from: 'willowdusk', type: 'PARTICIPATES_IN_FINANCING', to: 'larchmoor_series_a', properties: { is_lead: true }, confidence: 'high', sources: ['s1'] },
    { from: 'zed', type: 'WORKS_AT', to: 'larchmoor', properties: { role_title: 'Chief financial officer', is_current: true }, confidence: 'high', sources: ['s2'] }],
  dates: [{ entity: 'larchmoor_series_a', event_key: 'round_closed', label: 'Round closed', event_type: 'financing', is_target: false, date_precision: 'day', start_date: '2026-12-09', end_date: '2026-12-09', sources: ['s1'] }],
  ...over,
});
const parsed = (x: object) => { const c = parseChangeset(x); return { ...c, sources: c.sources.map(s => ({ ...s, check: quoteInText(TEXT, s.quote) ? 'found' as const : 'missing' as const })) }; };
const all = (c: ReturnType<typeof parsed>, verdict: Verdict['verdict'] = 'stated'): Verdict[] => factsOf(kb, c).map((_, n) => ({ n, verdict, why: 'Because.' }));

/** Claude's part: what it proposes for a page, and how the second reading judges it. */
const claude = (o: { drafts?: (object | string)[]; judge?: (facts: string) => Verdict[]; stories?: object[]; seen?: string[] } = {}): AskClaude => {
  let i = 0;
  return async body => {
    const text = (body.messages.at(-1)!.content as string), sys = JSON.stringify(body.system), json = (x: unknown) => ({ stop_reason: 'end_turn' as const, content: [{ type: 'text', text: JSON.stringify(x), citations: null }] as never });
    o.seen?.push(typeof text === 'string' ? text : JSON.stringify(text));
    if (sys.includes('last check')) return json({ verdicts: o.judge?.(text) ?? [...text.matchAll(/^(\d+)\. /gm)].map(m => ({ n: Number(m[1]), verdict: 'stated', why: 'It says so.' })) });
    if (sys.includes('You choose')) return json({ stories: o.stories ?? [{ best: 0, others: [], what: 'A new round', value: 'high' }] });
    const d = (o.drafts ?? [deal()])[i++];
    return typeof d === 'string' ? { stop_reason: 'end_turn' as const, content: [{ type: 'text', text: d, citations: null }] as never } : { stop_reason: 'tool_use' as const, content: [{ type: 'tool_use', id: `t${i}`, name: 'propose_changes', input: d }] as never };
  };
};
const RESULT: Found = { url: URL_, title: 'Larchmoor raises a Series A', date: TODAY, excerpt: 'Larchmoor Nuclear raised $120 million' };
const deps = (ask: AskClaude, more: Partial<Deps> = {}): Deps => ({ ask, spend: new Spend(), search: async q => (q.key.startsWith('find:topic:') ? [RESULT] : []), open: async () => ({ text: TEXT, title: 'Larchmoor raises', date: '2026-12-09', via: 'direct' }), ...more });
const go = async (d: Deps, o: Partial<Options> = {}, store = memoryStore(sample())) => { const r = await research(store, config, d, { cents: 1000, ...o }); return { r, store, data: await store.read(config) }; };

test('research: a page becomes facts, a log entry and a remembered page', async () => {
  const { r, data } = await go(deps(claude()));
  assert.equal(r.pages.length, 1); assert.equal(r.pages[0].page.state, 'saved'); assert.equal(r.pages[0].saved.length, 6); assert.deepEqual(data.inbox.held, []);
  assert.equal(data.kb.entities.find(e => e.id === 'larchmoor_series_a')!.financing_details!.amount_usd, 120_000_000);
  assert.equal(data.log.changes[0].origin, 'auto'); assert.ok(data.log.changes[0].evidence.every(e => e.check === 'found'));
  assert.equal(data.inbox.pages[0].state, 'saved'); assert.match(data.inbox.runs.find(x => x.check === 'research')!.note!, /6 facts added/);
  assert.ok(Object.keys(data.inbox.cursors).some(k => k.startsWith('find:')));
});
test('research: a page is only ever read once', async () => {
  let opened = 0; const d = () => deps(claude(), { open: async () => { opened++; return { text: TEXT, title: null, date: null, via: 'direct' }; } });
  const { store } = await go(d()), again = await go(d(), {}, store);
  assert.equal(opened, 1); assert.equal(again.r.pages.length, 0); assert.equal(again.r.found, 0);
});
test('research: two runs at once share the pages out', async () => {
  const store = memoryStore(sample()), pages = [1, 2, 3, 4, 5].map(i => `https://example.com/p/${i}`), read: string[] = [];
  const d = () => deps(claude({ drafts: Array(9).fill('Nothing new here.') }), { open: async u => { read.push(u); await new Promise(r => setTimeout(r, 5)); return { text: TEXT, title: null, date: null, via: 'direct' }; } });
  await research(store, config, d(), { cents: 1000, urls: pages, pages: 1 });
  await Promise.all([0, 1].map(() => research(store, config, { ...d(), search: null }, { cents: 1000 })));
  assert.equal(read.length, 5); assert.equal(new Set(read).size, 5); assert.ok((await store.read(config)).inbox.pages.every(p => p.state === 'nothing'));
});
test('research: problems go back to Claude, which fixes them', async () => {
  const wrong = deal({ sources: [said('Larchmoor Nuclear raised $150 million in a Series A round led by Willowdusk Ventures'), said(JOB, 's2')] }), seen: string[] = [];
  const { r } = await go(deps(claude({ drafts: [wrong, deal()], seen })));
  assert.equal(r.pages[0].page.state, 'saved'); assert.ok(seen.some(s => s.includes('not in the page text')));
});
test('research: words that are still not on the page after three tries take their facts with them', async () => {
  const wrong = deal({ sources: [said('Larchmoor Nuclear raised $120 million from people nobody has named'), said(JOB, 's2')] });
  const { r, data } = await go(deps(claude({ drafts: [wrong, wrong, wrong] })));
  assert.ok(!data.kb.entities.some(e => e.id === 'larchmoor_series_a')); assert.ok(data.kb.entities.some(e => e.id === 'zed')); assert.ok(r.pages[0].out.length >= 4);
});
test('research: what the second reading rejects is left out, with what hangs on it', async () => {
  const { r, data } = await go(deps(claude({ judge: t => [...t.matchAll(/^(\d+)\. (.*)$/gm)].map(m => ({ n: Number(m[1]), verdict: m[2].includes('raised Larchmoor') || m[2].includes('New entry: Larchmoor') ? 'not_stated' as const : 'stated' as const, why: 'It was only planned.' })) })));
  assert.deepEqual(data.kb.entities.filter(e => ['larchmoor_series_a', 'zed'].includes(e.id)).map(e => e.id), ['zed']); assert.equal(r.pages[0].hold.length, 0); assert.match(data.inbox.pages[0].note!, /only planned/);
});
test('research: in review mode a person saves or dismisses each one', async () => {
  const far = 'https://unknown.test/a', d = () => deps(claude(), { search: async () => [{ ...RESULT, url: far }] });
  // left to itself it saves them
  const alone = await go(d()); assert.ok(alone.data.inbox.held.length && alone.data.inbox.held.every(h => h.confirm), 'by itself it waits for a second source, not for a person');
  for (const yes of [true, false]) {
    const { r, store, data } = await go(d(), { review: true });
    assert.equal(r.pages[0].page.state, 'held'); assert.equal(data.inbox.held.length, 1); assert.match(data.inbox.held[0].why.join(), /first page used from unknown\.test/); assert.ok(!data.kb.entities.some(e => e.id === 'zed'));
    await decide(store, config, data.inbox.held[0].id, yes);
    const after = await store.read(config);
    assert.equal(after.kb.entities.some(e => e.id === 'zed'), yes); assert.equal(after.inbox.held.length, 0); assert.equal(after.inbox.pages[0].state, yes ? 'saved' : 'nothing');
    await assert.rejects(decide(store, config, data.inbox.held[0].id, true), /already decided/);
  }
});
test('research: review mode saves nothing by itself', async () => {
  const { data } = await go(deps(claude()), { review: true });
  assert.equal(data.log.changes.length, sample().log.changes.length); assert.equal(data.inbox.held.length, 1);
});
test('research: a page that cannot be opened gives way to another with the same story', async () => {
  const two = [RESULT, { ...RESULT, url: 'https://larchmoornuclear.com/other' }], open = async (u: string) => (u.endsWith('other') ? { text: TEXT, title: null, date: null, via: 'direct' as const } : null);
  const { data } = await go(deps(claude({ stories: [{ best: 0, others: [1, 1, 7], what: 'x', value: 'low' }] }), { search: async () => two, open }));
  assert.equal(data.inbox.pages[0].state, 'saved'); assert.ok(Object.values(data.kb.sources).some(s => s.url === 'https://larchmoornuclear.com/other'));
  const none = await go(deps(claude(), { open: async () => null })); assert.equal(none.r.pages[0].page.state, 'unreadable');
});
test('research: the money and the time both stop it, and a failed page gets three tries', async () => {
  assert.equal((await go(deps(claude()), { cents: 10 })).r.pages.length, 0);
  assert.equal((await go(deps(claude()), { until: Date.now() - 1 })).r.pages.length, 0);
  const store = memoryStore(sample()), bad = deps(claude(), { open: async () => { throw new Error('Firecrawl answered 500'); } });
  for (const [i, state] of (['waiting', 'waiting', 'failed'] as const).entries()) { const { data, r } = await go(bad, {}, store); assert.equal(data.inbox.pages[0].state, state); assert.equal(data.inbox.pages[0].tries, i + 1); assert.equal(r.pages.length, 1); }
});
test('research: a search that fails is reported, and the others still count', async () => {
  let k = 0; const { r, data } = await go(deps(claude(), { search: async () => { if (k++ === 1) throw new Error('Exa answered 500'); return [RESULT]; } }));
  assert.deepEqual(r.errors, ['Exa answered 500']); assert.equal(data.inbox.runs.find(x => x.check === 'research')!.ok, false); assert.equal(r.pages[0].page.state, 'saved');
});

test('the changes held in the sample can be saved', async () => {
  const store = memoryStore(made());
  for (const h of made().inbox.held) await decide(store, config, h.id, true);
  const d = await store.read(config); assert.ok(d.kb.entities.some(e => e.id === 'larchmoor_series_a')); assert.deepEqual(d.inbox.held, []); assert.equal(d.log.changes.length, made().log.changes.length + 2);
});

test('rules: what is left out when nobody is asked', () => {
  const run = (x: object, url = URL_) => { const c = parsed(deal(x)); return sort(kb, c, all(c), { url }); }, why = (x: object, url?: string) => { const r = run(x, url); assert.deepEqual(r.hold, []); return r.out.map(o => o.why).join(' '); };
  assert.deepEqual([run({}).hold, run({}).out], [[], []]);
  assert.match(why({ fields: [{ entity: 'larchmoor', field: 'description', to: 'x', sources: ['s1'] }] }, 'https://new.test/a'), /new\.test is not yet used enough/);
  assert.equal(why({ fields: [{ entity: 'larchmoor', field: 'description', to: 'x', sources: ['s1'] }] }, 'https://nrc.gov/a'), '');
  const own = kb.relationships[0]; assert.match(why({ removals: [{ link: own.id, why: 'It has ended for good.', sources: ['s1'] }] }, 'https://nrc.gov/a'), /would remove something/);
  // a new site adds, with less confidence
  const added = run({}, 'https://new.test/a'); assert.deepEqual(added.hold, []); assert.ok(added.save!.links.length && added.save!.links.every(l => l.confidence !== 'high'));
  assert.match(why({ metrics: [{ entity: 'larchmoor', metric_key: 'backlog', metric_type: 'monetary', status_kind: 'actual', unit: 'USD', value: 130_000_000, sources: ['s1'] }] }), /do not give \$130/);
  // a second chief executive, a round like one on file, another spelling of a company on file
  assert.match(why({ links: [...deal().links, { from: 'finn', type: 'WORKS_AT', to: kb.relationships.find(r => /chief executive/i.test(r.properties.role_title ?? ''))!.to_id, properties: { role_title: 'CEO' }, confidence: 'high', sources: ['s2'] }] }), /current chief executive/);
  const round = deal().entities[0] as { financing_details: object };
  assert.match(why({ entities: [{ ...round, id: 'h2', name: 'Hazelquill raise', financing_details: { ...round.financing_details, issuer_entity_id: 'hazelquill', round_stage: 'other', amount_usd: 300_000_000 } }], links: [{ from: 'hazelquill', type: 'RAISED_FINANCING', to: 'h2', confidence: 'high', sources: ['s1'] }], dates: [] }), /similar round/);
  assert.match(why({ entities: [{ id: 'oak', name: 'Oakumber Graphite, Inc.', entity_type: 'company', roles: ['component_manufacturer'], sources: ['s1'] }], links: [{ from: 'oak', type: 'SUPPLIES_COMPONENTS_TO', to: 'larchmoor', confidence: 'high', sources: ['s1'] }], dates: [] }), /may be Oakumber Graphite/);
  // the head of one division sits beside the president, and a plant may carry its owner's name
  const boss = kb.relationships.find(r => /chief executive/i.test(r.properties.role_title ?? ''))!, crowd = { ...kb, relationships: kb.relationships.map(r => (r === boss ? { ...r, properties: { ...r.properties, role_title: 'President' } } : r)) }, as = (title: string) => { const c = parsed(deal({ links: [...deal().links, { from: 'finn', type: 'WORKS_AT', to: boss.to_id, properties: { role_title: title }, confidence: 'high', sources: ['s2'] }] })); return sort(crowd, c, all(c), { url: URL_ }).out.length; };
  assert.deepEqual([as('President'), as('President and Chief Operating Officer'), as('President, Fuel Division')], [1, 1, 0]);
  // whoever takes over is saved when the page says the last one left
  const next = (edits: object[]) => run({ links: [...deal().links, { from: 'finn', type: 'WORKS_AT', to: boss.to_id, properties: { role_title: 'CEO' }, confidence: 'high', sources: ['s2'] }], link_edits: edits }, 'https://nrc.gov/a').out.length;
  assert.deepEqual([next([]), next([{ link: boss.id, properties: { is_current: false }, sources: ['s2'] }])], [1, 0]);
  const plant = (entity_type: string, name = 'Oakumber Graphite Works') => why({ entities: [{ id: 'oak2', name, entity_type, roles: ['component_manufacturer'], sources: ['s1'] }], links: [{ from: 'larchmoor', type: 'OPERATES', to: 'oak2', confidence: 'high', sources: ['s1'] }], dates: [] });
  assert.equal(plant('facility'), ''); assert.equal(plant('investor'), ''); assert.match(plant('facility', 'Oakumber Graphite'), /may be/);
  // no verdict is not a yes
  const c = parsed(deal()); assert.equal(sort(kb, c, [], { url: URL_ }).save, null); assert.equal(sort(kb, c, all(c, 'on_file'), { url: URL_ }).save, null);
});
test('rules: a fact left out takes what depends on it along, and leaves the rest', () => {
  const c = parsed(deal()), v = all(c), at = factsOf(kb, c).findIndex(f => f.text.startsWith('New entry: Larchmoor Series A'));
  v[at] = { n: at, verdict: 'on_file', why: 'Same as another round.' };
  const r = sort(kb, c, v, { url: URL_ });
  assert.deepEqual(r.save!.entities.map(e => e.id), ['zed']); assert.deepEqual([r.hold.length, r.out.length], [0, 4]);
  const w = sort(kb, c, v, { url: URL_, review: true }); assert.equal(w.save, null); assert.equal(w.out.length, 0);
});
test('rules: in review mode every fact is held, with each doubt', () => {
  const c = parsed(deal()), v = all(c), f = factsOf(kb, c), at = (s: string) => f.findIndex(x => x.text.startsWith(s));
  for (const [s, w] of [['New entry: Larchmoor Series A', 'One doubt.'], ['New entry: Zed Sample', 'Another doubt.']]) v[at(s)] = { n: at(s), verdict: 'on_file', why: w };
  const r = sort(kb, c, v, { url: URL_, review: true }); assert.equal(r.save, null); assert.deepEqual(r.out, []); assert.equal(r.hold.flatMap(h => h.facts).length, f.length); assert.match(r.hold.flatMap(h => h.why).join(' '), /One doubt[\s\S]*Another doubt/);
});
test('research: a page read later is told what earlier ones added', async () => {
  const seen: string[] = [], { store } = await go(deps(claude({ seen }))); assert.ok(!seen.some(s => s.includes('added_since_the_list')));
  const { draft } = await import('@/lib/research/claude'), { reference } = await import('@/lib/research/context'), now = join(config, await store.read(config));
  await draft(claude({ drafts: ['Nothing.'], seen }), now, { url: URL_, title: 'x' }, { text: TEXT, title: 'x', date: null, via: 'direct' }, TODAY, reference(kb), () => []);
  assert.match(seen.at(-1)!, /<added_since_the_list>\nlarchmoor_series_a "[^\n]*\nzed "Zed Sample" person\n<\/added/);
});
test('rules: what goes back to Claude', () => {
  const bad = (x: object) => faults(kb, parsed(deal(x)), TEXT, TODAY).join('\n');
  assert.equal(bad({}), '');
  assert.match(bad({ entities: [...deal().entities, { id: 'ghost', name: 'Ghost Capital', entity_type: 'investor', roles: ['investor'], sources: ['s1'] }] }), /never writes the name "Ghost Capital"[\s\S]*ghost has no link/);
  assert.match(bad({ dates: [{ ...deal().dates[0], start_date: '2027-03-01', end_date: '2027-03-01' }] }), /is_target has to be true/);
  assert.match(bad({ links: deal().links.slice(1) }), /needs a RAISED_FINANCING link/);
});

test('figures: digits, words, scales and currencies', () => {
  const usd = (t: string, value: number) => statesFigure(t, { value, kind: 'usd' }), num = (t: string, value: number) => statesFigure(t, { value, kind: 'number' });
  assert.ok(usd('raised $215.6 million', 215_600_000)); assert.ok(usd('a $465M Series D at $4B', 4e9)); assert.ok(usd('$1,250,000 grant', 1_250_000)); assert.ok(usd('USD 3.5bn', 3.5e9));
  assert.ok(!usd('raised $215.6 million', 216_000_000)); assert.ok(!usd('raised €20 million', 20e6)); assert.ok(!usd('C$20 million', 20e6)); assert.ok(!usd('20 million euros', 20e6)); assert.ok(!usd('$2.5 million', 5e6));
  assert.ok(num('a 12-reactor plant', 12)); assert.ok(num('twelve reactors', 12)); assert.ok(num('1.9 GW of power', 1900)); assert.ok(num('up to 1,872 MW', 1872)); assert.ok(!num('up to 1,872 MW', 872));
});
test('pages: the main text, and markdown without its marks', () => {
  const p = `<p>${'Fuel is made here. '.repeat(50)}</p>`;
  const t = plainText(`<html><script>var x="secret"</script><nav>Menu</nav><article><h1>Title</h1>${p}<p>A &amp; B</p></article><footer>Foot</footer></html>`);
  assert.match(t, /^Title\nFuel/); assert.match(t, /A & B$/); assert.doesNotMatch(t, /secret|Menu|Foot/);
  assert.equal(fromMarkdown('# **Big** [news](https://a.test/x_(1)) from _Oak_\n\n![pic](https://a.test/p.png)\n\n> said \\$5'), 'Big news from Oak\n\nsaid $5');
});
test('context: a page brings only what is on file about the names in it', () => {
  const ind = join(config, sample());
  assert.deepEqual(mentions(ind, 'Hazelquill Reactors and hazelquill reactors signed with Yewgate Capital').slice(0, 2), ['hazelquill', 'yewgate']);
  const s = onFile(ind, 'Hazelquill Reactors raised more'); assert.match(s, /ENTITY hazelquill /); assert.match(s, /ENTITY hazelquill_series_b/); assert.doesNotMatch(s, /ENTITY larchmoor/);
  const two = ind.kb.entities.find(p => /^(project|facility)$/.test(p.entity_type) && new Set(ind.kb.relationships.filter(r => r.to_id === p.id).map(r => r.from_id)).size > 1)!, ends = [...new Set(ind.kb.relationships.filter(r => r.to_id === two.id).map(r => r.from_id))], called = (id: string) => ind.kb.entities.find(e => e.id === id)!.name;
  assert.match(onFile(ind, `${called(ends[0])} and ${called(ends[1])} spoke`), new RegExp(`ENTITY ${two.id} `));
  assert.ok(onFile(ind, ind.kb.entities.map(e => e.name).join(', '), 3000).length <= 3000);
});
test('searches: topics every day, companies in turn, and only what is new since', () => {
  const ind = join(config, sample()), first = queries(ind, TODAY), about = first.filter(q => q.news).map(q => q.key), companies = kb.entities.filter(e => e.entity_type === 'company').length;
  assert.equal(about.length, Math.ceil(companies / 7)); assert.equal(first[0].since, '2026-12-08');
  const next = queries({ ...ind, inbox: { ...ind.inbox, cursors: Object.fromEntries(first.map(q => [q.key, TODAY])) } }, '2026-12-23');
  assert.ok(next.filter(q => q.news).every(q => !about.includes(q.key))); assert.equal(next[0].since, '2026-12-19');
  assert.ok(skipped('https://www.linkedin.com/x')); assert.ok(skipped('javascript:alert(1)')); assert.ok(!skipped('https://notx.com/a')); assert.ok(skipped('https://a.b.test/', ['b.test']));
  assert.ok(knownSite(kb, 'https://news.example.com/a')); assert.ok(knownSite(kb, 'https://www.energy.gov/a')); assert.ok(!knownSite(kb, 'https://badexample.com/')); assert.ok(!knownSite(kb, 'https://energy.gov.evil.test/'));
});
test('settings', () => {
  const env = (x: object) => x as NodeJS.ProcessEnv;
  assert.deepEqual(researchSettings(env({})), { cents: 200, review: false }); assert.equal(researchSettings(env({ RESEARCH_SAVE: 'review' })).review, true);
  assert.throws(() => researchSettings(env({ RESEARCH_BUDGET_CENTS: '2.5' })), /whole number/); assert.throws(() => researchSettings(env({ RESEARCH_SAVE: 'yes' })), /auto or review/);
});

test('research: a small model reads each page twice, and the strong one checks both', async () => {
  const whole = deal(), first = deal({ entities: [whole.entities[0]], links: whole.links.slice(0, 2), sources: [said(ROUND)] }), second = deal({ entities: [whole.entities[1]], links: [whole.links[2]], dates: [], sources: [said(JOB, 's2')] });
  const read: string[] = [], judged: string[] = [];
  const { r, data } = await go(deps(claude({ seen: judged }), { readers: [claude({ drafts: [first, second], seen: read })] }));
  assert.equal(read.length, 2); assert.match(read[1], /first reader/); assert.equal(r.pages.length, 1);
  assert.equal(r.pages[0].saved.length, 6); assert.ok(data.kb.entities.some(e => e.id === 'larchmoor_series_a') && data.kb.entities.some(e => e.id === 'zed'));
  assert.equal(data.inbox.pages[0].state, 'saved'); assert.equal(judged.length, 3, 'one choice of pages and two checks');
});
test('research: when the small model cannot read a page the strong one does, and a failed second reading keeps the first', async () => {
  const broken: AskClaude = async () => { throw new Error('No answer.'); };
  assert.equal((await go(deps(claude(), { readers: [broken, broken] }))).r.pages[0].saved.length, 6);
  let n = 0; const once = claude(), reader: AskClaude = async b => { if (n++) throw new Error('No answer.'); return once(b); };
  const { r } = await go(deps(claude(), { readers: [reader] }));
  assert.equal(r.pages[0].saved.length, 6); assert.equal(r.pages[0].page.state, 'saved');
});

test('reader: OpenRouter gets a request it can read, its cost counts, and a refused key is not tried twice', async () => {
  const sent: { url: string; auth: string | null; body: Record<string, unknown> }[] = []; let status = 200;
  const get = (async (url: string | URL | Request, init?: RequestInit) => {
    sent.push({ url: String(url), auth: new Headers(init?.headers).get('authorization'), body: JSON.parse(String(init?.body)) });
    return new Response(JSON.stringify(status === 200 ? { id: 'm', type: 'message', role: 'assistant', model: READER, content: [{ type: 'text', text: 'Hi' }], stop_reason: 'end_turn', usage: { input_tokens: 1000, output_tokens: 10, cost: 0.004 } } : { error: { message: 'no' } }), { status, headers: { 'content-type': 'application/json' } });
  }) as typeof fetch;
  const spend = new Spend(), ask = openRouter('k', spend, undefined, get), body = { max_tokens: 10, messages: [{ role: 'user' as const, content: 'Hi' }], tools: [{ name: 't', input_schema: { type: 'object' as const }, eager_input_streaming: true }] };
  assert.equal((await ask(body)).stop_reason, 'end_turn'); assert.equal(spend.usd, 0.004);
  assert.match(sent[0].url, /^https:\/\/openrouter\.ai\/api\/v1\/messages/); assert.equal(sent[0].auth, 'Bearer k'); assert.equal(sent[0].body.model, READER); assert.doesNotMatch(JSON.stringify(sent[0].body), /eager/);
  status = 401; await assert.rejects(ask(body), /refused the key/); const n = sent.length;
  await assert.rejects(ask(body), /refused the key/); assert.equal(sent.length, n);
  status = 403; await assert.rejects(openRouter('k', spend, undefined, get)(body), /refused the key/);
  const spent = (async () => new Response(JSON.stringify({ error: { message: 'Key limit exceeded (total limit)' } }), { status: 403, headers: { 'content-type': 'application/json' } })) as typeof fetch;
  await assert.rejects(openRouter('k', spend, undefined, spent)(body), /out of credit/);
});
test('reader: when OpenRouter is out the next one reads, and the run says so without failing', async () => {
  const { r, data } = await go(deps(claude(), { readers: [async () => { throw new Error('The OpenRouter account is out of credits.'); }, claude({ drafts: [deal(), 'Nothing more.'] })] }));
  assert.equal(r.pages[0].saved.length, 6); assert.deepEqual(r.errors, []);
  assert.match(data.inbox.runs.find(x => x.check === 'research')!.note!, /A backup read some pages: The OpenRouter account is out of credits\./);
});
test('research: headlines show by themselves only from known sites, never over one on file, and in the publisher’s words', async () => {
  const TITLE = 'Larchmoor Nuclear raises a Series A', news = async (url: string, o: Partial<Options> = {}, had: object[] = []) => {
    const s = sample(), d = deps(claude({ drafts: Array(4).fill('Nothing new here.') }), { search: async q => (q.key.startsWith('find:topic:') ? [{ ...RESULT, title: TITLE, url }] : []) });
    return (await go(d, o, memoryStore({ ...s, picks: { ...s.picks, news: had as never } }))).data.picks.news ?? [];
  };
  const [open] = await news(URL_); assert.equal(open.url, URL_); assert.equal(open.title, TITLE); assert.equal(open.point, undefined);
  assert.deepEqual(await news('https://unknown-site.test/larchmoor'), []);
  assert.equal((await news(URL_, { review: true })).length, 1);
  const mine = { date: TODAY, title: 'Mine', url: URL_, publisher: 'Example', about: ['larchmoor'] };
  assert.deepEqual((await news(URL_, {}, [mine])).map(x => x.title), ['Mine']);
});

const GOV = 'https://nrc.gov/a', NEW = 'https://new.test/a';
test('rules: only a trusted site moves a target, by the date the page itself carries', () => {
  const dated = structuredClone(kb), e = dated.entities.find(x => x.dates.some(d => d.is_target))!, old = e.dates.find(d => d.is_target)!; old.sources.forEach(id => { dated.sources[id].published_date = '2026-01-01'; });
  const c = (over: object = {}) => parsed({ ...deal(), entities: [], links: [], dates: [{ entity: e.id, event_key: old.event_key, label: 'Moved', event_type: old.event_type, is_target: true, date_precision: 'day', start_date: '2031-05-05', end_date: '2031-05-05', sources: ['s1'], ...over }] });
  const run = (date: string | null, url = GOV, x = c(), on = dated) => sort(on, x, all(x), { url, date, today: '2030-06-01' });
  assert.equal(run('1999-01-01').save, null); assert.equal(run('2030-07-01').save, null, 'a date still to come'); assert.equal(run(null).save, null, 'the page has no date, whatever the model says');
  assert.equal(run('2030-01-01', NEW).save, null); assert.equal(run('2030-01-01', GOV, c({ event_type: old.event_type === 'financing' ? 'regulatory' : 'financing' })).save, null, 'another kind of event');
  const undated = structuredClone(dated); old.sources.forEach(id => { undated.sources[id].published_date = null; }); assert.equal(run('2030-01-01', GOV, c(), undated).save, null);
  assert.match(factsOf(dated, c())[0].text, /replaces the target on file for the same event/);
  const { kb: after, entry } = applyChangeset(structuredClone(dated), run('2030-01-01').save!, 'auto', new Date().toISOString());
  assert.deepEqual(after.entities.find(x => x.id === e.id)!.dates.filter(d => d.event_key === old.event_key && d.is_target).map(d => [d.id, d.start_date]), [[old.id, '2031-05-05']]);
  assert.deepEqual(entry.fields, [{ entity: e.id, field: `dates.${old.event_key}`, from: old.start_date, to: '2031-05-05' }]);
});
test('rules: only a trusted site ends a link, and with it a job', () => {
  const boss = kb.relationships.find(r => /chief executive/i.test(r.properties.role_title ?? ''))!, open = { ...kb, relationships: kb.relationships.map(r => (r === boss ? { ...r, properties: { ...r.properties, end_date: null, is_current: null } } : r)) };
  const left = (url: string, properties: object) => { const x = parsed(deal({ links: [...deal().links, { from: 'finn', type: 'WORKS_AT', to: boss.to_id, properties: { role_title: 'CEO' }, confidence: 'high', sources: ['s2'] }], link_edits: [{ link: boss.id, properties, sources: ['s2'] }] })); return sort(open, x, all(x), { url }).out.length; };
  for (const p of [{ end_date: '2026-12-01' }, { is_current: false }]) assert.deepEqual([left(NEW, p), left(GOV, p)], [2, 0]);
  const again = (url: string) => { const x = parsed(deal({ links: [...deal().links, { from: boss.from_id, type: 'WORKS_AT', to: boss.to_id, properties: { end_date: '2026-12-01' }, modality: boss.modality, confidence: 'high', sources: ['s2'] }] })); return sort(open, x, all(x), { url }).out.length; };
  assert.deepEqual([again(NEW), again(GOV)], [1, 0]);
});
test('rules: a title is the top post unless it names a part of the company', () => {
  const boss = kb.relationships.find(r => /chief executive/i.test(r.properties.role_title ?? ''))!, at = kb.entities.find(e => e.id === boss.to_id)!.name.split(' ')[0];
  const out = (role_title: string) => { const x = parsed(deal({ links: [...deal().links, { from: 'finn', type: 'WORKS_AT', to: boss.to_id, properties: { role_title }, confidence: 'high', sources: ['s2'] }] })); return sort(kb, x, all(x), { url: GOV }).out.length; };
  for (const t of ['CEO', 'Visionary Chief Executive Officer', 'Chief Executive Officer and Chief Investment Officer', 'CEO, effective January', 'Chairman, president and chief executive']) assert.equal(out(t), 1, t);
  for (const t of [`Chief Executive Officer, ${at} USA`, 'Chief Executive, Fuel Division', 'Chief Executive for Plant Business Division']) assert.equal(out(t), 0, t);
});
test('research: a page is judged as the site it really was on', async () => {
  const at = async (url: string | null) => (await go(deps(claude(), { open: async () => ({ text: TEXT, title: null, date: null, via: 'direct', url }) }))).data;
  const zed = (d: Awaited<ReturnType<typeof at>>) => [d.kb.relationships.find(r => r.from_id === 'zed')?.confidence, d.inbox.held.length];
  assert.deepEqual(zed(await at('https://larchmoornuclear.com/moved')), ['high', 0]);
  for (const u of ['https://elsewhere.test/a', null]) { const [saved, waits] = zed(await at(u)); assert.equal(saved, undefined); assert.ok(Number(waits) > 0); }
});
test('research: when the data moves on before the facts are written, they are judged again', async () => {
  const store = memoryStore(sample()), read = store.read.bind(store), write = store.write.bind(store); let slipped = false;
  store.write = async (...a: Parameters<typeof write>) => { if (!slipped && a[2].kb) { slipped = true; const now = await read(config), x = structuredClone(now.kb), zed = structuredClone(x.entities.find(e => e.entity_type === 'person')!); x.entities.push({ ...zed, id: 'zed_before', name: 'Zed Sample' }); x.meta.counts.entities++; await write(config, now.version, { kb: x }, 'Someone else'); } return write(...a); };
  const { data } = await go(deps(claude()), {}, store); assert.ok(slipped); assert.ok(data.kb.entities.some(e => e.id === 'larchmoor_series_a')); assert.ok(!data.kb.entities.some(e => e.id === 'zed'), 'the one added meanwhile is the same person');
});
test('rules: a site does not become trusted through what the research saved by itself', () => {
  const src = Object.values(kb.sources)[0], more = (urls: string[]) => ({ sources: { ...kb.sources, ...Object.fromEntries(urls.map((url, i) => [`x${i}`, { ...src, url }])) } }), pages = ['https://new.test/1', 'https://new.test/2', 'https://new.test/3'];
  const log = (origin: 'auto' | 'research') => [{ ...made().log.changes[0], origin, evidence: pages.map((_, i) => ({ source: `x${i}`, quote: '', check: null })) }], at = 'https://new.test/4';
  assert.ok(relied(vetted(more(pages), log('research')), at)); assert.ok(!relied(vetted(more(pages), log('auto')), at)); assert.ok(!knownSite(vetted(more(pages), log('auto')), at));
  assert.ok(!relied(more([pages[0], pages[0], pages[0]]), at), 'one page cited three times is one page');
});
