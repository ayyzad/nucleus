/** Big news waits for a second source, and holes in the supply lines are looked for. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { join } from '@/industries/types';
import { EMPTY } from '@/lib/coverage';
import { foundNobody, missing } from '@/lib/research/chain';
import { Spend, type AskClaude } from '@/lib/research/claude';
import { firstHand, needsBacking, origins, site, type Backing } from '@/lib/research/confirm';
import { factsOf } from '@/lib/research/facts';
import { posts } from '@/lib/research/posts';
import { sort } from '@/lib/research/rules';
import { research } from '@/lib/research/run';
import { lookups, type Found } from '@/lib/research/search';
import { urlKey } from '@/lib/updates/apply';
import { parseChangeset } from '@/lib/updates/proposal';
import { memoryStore } from '@/lib/updates/store';
import type { Changeset, HeldChange } from '@/lib/updates/types';
import { config, sample as made } from './data';

const sample = () => { const d = made(); return { ...d, inbox: { ...d.inbox, pages: [], held: [], signals: [], cursors: {} } }; };
const kb = sample().kb, boss = kb.relationships.find(r => /chief executive/i.test(r.properties.role_title ?? ''))!, TODAY = '2026-12-23';
const A = 'https://dailyatom.test/a', B = 'https://gridpost.test/b';
const supply: Backing['supply'] = t => t.startsWith('SUPPLIES') || t === 'FABRICATES_FUEL_FOR';
const none = { entities: [], fields: [], links: [], link_edits: [], removals: [], metrics: [], dates: [], questions: [], answered: [] };
const source = (url: string, quote = `Words of ${url}`) => ({ ref: 's1', url, title: 'T', publisher: null, published_date: TODAY, source_type: 'web_article', quote });
const change = (x: object, url = A, quote?: string): Changeset => { const c = parseChangeset({ title: 'News', note: '', ...none, sources: [source(url, quote)], ...x }); return { ...c, sources: c.sources.map(s => ({ ...s, check: 'found' as const })) }; };
const run = (c: Changeset, url: string, waiting: HeldChange[] = [], text = 'Plain words.', on = kb) => sort(on, c, factsOf(on, c).map((_, n) => ({ n, verdict: 'stated' as const, why: '' })), { url, today: TODAY, backing: { waiting, text, supply } });
const wait = (c: Changeset, url = A, text?: string, on = kb): HeldChange[] => run(c, url, [], text, on).hold.map((h, i) => ({ id: `h${i}`, at: TODAY, page: urlKey(url), change: h.change, why: h.why, confirm: h.confirm }));
/** Both sites have been cited before, often enough to overwrite. */
const trusted = { ...kb, sources: { ...kb.sources, ...Object.fromEntries([A, B].flatMap(u => [1, 2, 3].map(i => [`${u}${i}`, { ...Object.values(kb.sources)[0], url: `${u}${i}` }]))) } };
const facility = kb.entities.find(e => e.entity_type === 'facility')!, two = kb.entities.filter(e => e.entity_type === 'company').slice(0, 2);
const deal = (over: object = {}, url = A, quote?: string) => change({ links: [{ from: two[0].id, type: 'SUPPLIES_EQUIPMENT_TO', to: two[1].id, modality: 'confirmed', properties: { amount_usd: null, ...(over as { properties?: object }).properties }, confidence: 'medium', sources: ['s1'], ...Object.fromEntries(Object.entries(over).filter(([k]) => k !== 'properties')) }] }, url, quote);

test('what waits, and what one page is enough for', () => {
  const date = (label: string, event_type: string, over = {}) => change({ dates: [{ entity: facility.id, event_key: 'x', label, event_type, is_target: false, date_precision: 'day', start_date: '2026-12-01', end_date: '2026-12-01', sources: ['s1'], ...over }] });
  const job = (role_title: string) => change({ links: [{ from: boss.from_id, type: 'WORKS_AT', to: two.find(c => c.id !== boss.to_id)!.id, properties: { role_title, is_current: true }, confidence: 'medium', sources: ['s1'] }] });
  const need = (c: Changeset) => !!needsBacking(kb, c, factsOf(kb, c)[0], A, true, { waiting: [], text: '', supply }, () => true);
  const yes: [string, Changeset][] = [['chief executive', job('Chief Executive Officer')], ['interim chief executive', job('Interim CEO')], ['supply deal', deal()], ['license', date('NRC granted the construction permit', 'regulatory')], ['refusal', date('Licence refused', 'regulatory')], ['start', date('Commercial operations began', 'construction')], ['closing', date('Mine shut down', 'other')], ['takeover', date('Acquired by a rival', 'corporate')], ['takeover after talks', date('Acquired by a rival after months of talks', 'corporate')], ['contract after a memorandum', date('Signed a supply contract that follows the memorandum', 'commercial_contract')], ['chief executive amid talks', date('Chief executive resigned during merger talks', 'corporate')], ['owner', deal({ type: 'OWNS' })], ['stake', deal({ type: 'INVESTS_IN' })],
    ['status', change({ fields: [{ entity: facility.id, field: 'status.operational_status', to: 'defunct', sources: ['s1'] }] })]];
  const no: [string, Changeset][] = [['engineer', job('Chief engineer')], ['vice president', job('Vice President, Fuel')], ['talks', deal({ modality: 'considering' })], ['memorandum', deal({ modality: 'mou' })], ['application', date('Submitted the license application', 'regulatory')], ['progress', date('Foundation poured', 'construction')], ['partners', deal({ type: 'PARTNERS_WITH' })], ['takeover talks', date('In talks to be acquired', 'corporate')], ['signed memorandum', date('Signed a memorandum of understanding', 'commercial_contract')], ['new target', date('First power', 'operations_target', { is_target: true, event_key: 'brand_new' })]];
  for (const [k, c] of yes) assert.ok(need(c), k); for (const [k, c] of no) assert.ok(!need(c), k);
});

test('a lesser post beside a top one hides nothing', () => {
  assert.deepEqual(posts('CEO and Vice Chairman'), ['chief executive']); assert.deepEqual(posts('Chief Executive Officer, former CFO'), ['chief executive']); assert.deepEqual(posts('Vice President and Chief Financial Officer'), ['chief financial officer']);
  for (const t of ['Executive Vice President', 'Vice-Chair', 'Former CEO', 'Assistant to the President', 'Interim CEO']) assert.deepEqual(posts(t), [], t);
});

test('the company, a government and a press release are enough by themselves', () => {
  const c = change({ dates: [{ entity: 'larchmoor', event_key: 'x', label: 'Acquired', event_type: 'corporate', is_target: false, date_precision: 'day', start_date: '2026-12-01', end_date: '2026-12-01', sources: ['s1'] }] }), f = factsOf(kb, c)[0], is = (url: string, known = true, text = '') => firstHand(kb, c, f, url, known, text);
  assert.ok(is('https://ir.larchmoornuclear.com/a')); assert.ok(is('https://www.larchmoor-nuclear.com/a')); assert.ok(is('https://nrc.gov/a')); assert.ok(is('https://www.cnsc-ccsn.gc.ca/a'));
  assert.ok(!is('https://larchmoornuclear.com/a', false), 'a site nobody has cited could be anyone’s'); assert.ok(!is('https://larchmoornuclear-news.com/a')); assert.ok(!is('https://larchmoornuclear.com.evil.test/a')); assert.ok(!is('https://nrc.gov.evil.test/a'));
  const wire = (text: string) => is('https://www.prnewswire.com/a', false, text);
  assert.ok(wire('Larchmoor Nuclear today announced.\nSOURCE Larchmoor Nuclear, Inc.')); assert.ok(!wire('Larchmoor Nuclear was bought today.\nSOURCE Some Buyer LLC'), 'named in it, but not the issuer'); assert.ok(!wire('Larchmoor Nuclear today announced.'), 'no issuer given');
  assert.ok(!wire('SOURCE Larchmoor Nuclear\nMore words.\nSOURCE Some Buyer LLC'), 'the wire has the last word'); assert.ok(!wire(`SOURCE Larchmoor Nuclear\n${'More words. '.repeat(400)}`), 'far from the end');
  for (const bad of [`SOURCE ${'Some Buyer '.repeat(20)}`, 'SOURCE', '**SOURCE** Some Buyer']) for (const t of [`${bad}\nSOURCE Larchmoor Nuclear`, `SOURCE Larchmoor Nuclear\n${bad}`]) assert.ok(!wire(t), 'a line that cannot be read');
  assert.ok(!is('https://www.globenewswire.com/a', false, 'News.\nSOURCE Larchmoor Nuclear'), 'a wire that leaves it to the text');
  assert.equal(site('https://news.bbc.co.uk/x'), 'bbc.co.uk'); assert.equal(site('https://a.b.powermag.com/x'), 'powermag.com');
});

test('a second site confirms it, and both are cited', () => {
  const first = run(deal(), A, [], undefined, trusted); assert.equal(first.save, null); assert.match(first.hold[0].why[0], /second source/); assert.ok(first.hold[0].confirm!.search.includes(two[0].name.split(' (')[0]));
  const waiting = wait(deal(), A, undefined, trusted), r = run(deal({}, B), B, waiting, undefined, trusted);
  assert.deepEqual(r.save!.links[0].sources.map(x => r.save!.sources.find(s => s.ref === x)!.url), [B, A]); assert.deepEqual(r.backed, [{ id: 'h0', again: false }]); assert.equal(r.hold.length, 0);
});

test('a copy, a shared agency, the same site and a credit do not confirm it', () => {
  const words = 'The two companies signed a contract on Tuesday for twelve pumps to be delivered by 2029', waiting = wait(deal({}, A, words), A, undefined, trusted), wire = wait(deal(), A, 'Reuters reported on Tuesday.', trusted);
  for (const [why, url, text, w] of [['copied', B, `Today: ${words}.`, waiting], ['agency', B, 'As Reuters reported.', wire], ['same site', 'https://www.dailyatom.test/other', 'Plain.', waiting], ['credit', B, 'DailyAtom was first to report it.', waiting]] as const) {
    const r = run(deal({}, url), url, [...w], text, trusted); assert.equal(r.save, null, why); assert.equal(r.hold.length, 0, why); assert.match(r.out[0].why, /same report/, why); assert.deepEqual(r.backed, [], why);
  }
  assert.deepEqual(origins('https://www.reuters.com/x', ''), ['reuters.com', 'reuters']);
});

test('two sites nobody has relied on do not confirm each other', () => { assert.equal(run(deal({}, B), B, wait(deal())).save, null); });

test('different figures are different stories, and a figure only one gives is left off', () => {
  const says = (n: number | null, url: string) => deal({ properties: { amount_usd: n } }, url, n ? `The deal is worth $${n / 1e6} million, says ${url}` : undefined), w = (n: number | null) => wait(says(n, A), A, undefined, trusted), b = (n: number | null, x: HeldChange[]) => run(says(n, B), B, x, undefined, trusted);
  assert.equal(b(90e6, w(50e6)).save, null); assert.equal(b(90e6, w(50e6)).hold.length, 1); assert.equal(b(50e6, w(50e6)).save!.links[0].properties!.amount_usd, 50e6); assert.equal(b(50e6, w(null)).save!.links[0].properties!.amount_usd, null);
});

test('a new chief executive and the one who leaves wait together', () => {
  const swap = (url: string) => change({ entities: [{ id: 'quill', name: 'Quill Vane', entity_type: 'person', roles: ['executive'], sources: ['s1'] }], links: [{ from: 'quill', type: 'WORKS_AT', to: boss.to_id, properties: { role_title: 'Chief Executive Officer', is_current: true }, confidence: 'medium', sources: ['s1'] }], link_edits: [{ link: boss.id, properties: { is_current: false }, sources: ['s1'] }] }, url);
  const open = { ...trusted, relationships: trusted.relationships.map(r => (r.id === boss.id ? { ...r, properties: { ...r.properties, end_date: null, is_current: null } } : r)) };
  const a = run(swap(A), A, [], undefined, open); assert.equal(a.save, null); assert.equal(a.hold.length, 1); assert.equal(a.hold[0].facts.length, 3);
  const b = run(swap(B), B, wait(swap(A), A, undefined, open), undefined, open); assert.equal(b.hold.length, 0); assert.equal(b.saved.length, 3); assert.equal(b.backed.length, 1);
  // the arrival alone is not enough to push out whoever is on file
  const only = change({ entities: swap(A).entities, links: swap(A).links }), half = run(swap(B), B, wait(only, A, undefined, { ...open, relationships: open.relationships.filter(r => r.id !== boss.id) }), undefined, open);
  assert.ok(!half.save?.links.length);
});

test('every figure and every name has to be in both, or it is not confirmed', () => {
  const vol = (max_volume: number | null, volume_unit: string | null, url: string) => deal({ properties: { max_volume, volume_unit } }, url, max_volume ? `Up to ${max_volume} in all, says ${url}` : undefined), b = (x: Changeset, w: Changeset) => run(x, B, wait(w, A, undefined, trusted), undefined, trusted);
  assert.equal(b(vol(500, 'tonnes', B), vol(200, 'tonnes', A)).save, null); assert.equal(b(vol(500, 'tonnes', B), vol(500, 'tonnes', A)).save!.links[0].properties!.max_volume, 500);
  for (const other of [vol(null, null, A), vol(500, 'pounds', A)]) assert.equal(b(vol(500, 'tonnes', B), other).save!.links[0].properties!.max_volume, null);
  const event = (label: string, url: string, quote: string) => change({ dates: [{ entity: two[0].id, event_key: 'x', label, event_type: 'corporate', is_target: false, date_precision: 'day', start_date: '2026-12-01', end_date: '2026-12-01', sources: ['s1'] }] }, url, quote);
  const first = event('Acquired by Northgate Metals', A, 'Northgate Metals has bought it');
  assert.equal(b(event('Acquired by Redwick Capital', B, 'Redwick Capital has bought it'), first).save, null, 'another buyer'); assert.ok(b(event('Bought by Northgate Metals', B, 'It now belongs to Northgate Metals'), first).save);
  assert.equal(b(event('Northgate completes the takeover', B, 'The takeover is complete'), event('Redwick completes the takeover', A, 'The takeover was completed')).save, null, 'a buyer named first');
  assert.equal(b(event('Bought', B, 'It has a new owner'), event('Bought by Northgate Metals', A, 'Northgate Metals has bought it')).save, null, 'only one names the buyer');
});

test('beside a site relied on, an unknown one adds nothing of its own', () => {
  const one = { ...kb, sources: Object.fromEntries(Object.entries(trusted.sources).filter(([k]) => !k.startsWith(B))) }, note = (scope_note: string, url: string) => deal({ properties: { scope_note } }, url);
  const r = run(note('And everything else', B), B, wait(note('Pumps', A), A, undefined, one), undefined, one); assert.equal(r.save!.links[0].properties!.scope_note, 'Pumps');
});

test('a post only the first site gives is not saved with the one both give', () => {
  const one = { ...kb, relationships: kb.relationships.filter(r => r.id !== boss.id), sources: Object.fromEntries(Object.entries(trusted.sources).filter(([k]) => !k.startsWith(B))) }, hire = (role_title: string, url: string) => change({ entities: [{ id: 'quill', name: 'Quill Vane', entity_type: 'person', roles: ['executive'], sources: ['s1'] }], links: [{ from: 'quill', type: 'WORKS_AT', to: boss.to_id, properties: { role_title, is_current: true }, confidence: 'medium', sources: ['s1'] }] }, url);
  const both = (b: string, a: string) => run(hire(b, B), B, wait(hire(a, A), A, undefined, one), undefined, one).save?.links[0]?.properties!.role_title;
  assert.equal(both('Chief Executive Officer', 'Chief Executive Officer and Chairman'), 'Chief executive'); assert.equal(both('CEO and Supreme Ruler', 'Chief Executive Officer and Chairman'), 'Chief executive', 'nor what only the unknown one adds');
  assert.equal(both('CEO', 'Chief Executive Officer'), 'Chief Executive Officer'); assert.equal(both('Chief Executive Officer', 'Interim Chief Executive Officer'), undefined, 'filling in is something else');
});

test('a page does not make itself the owner of what someone else is on file as owning', () => {
  const other = kb.entities.find(e => e.entity_type === 'company' && e.id !== 'larchmoor')!, like = kb.relationships[0];
  const bare = { ...kb, relationships: kb.relationships.filter(r => r.to_id !== facility.id) }, owned = { ...bare, relationships: [...bare.relationships, { ...like, id: 'owned', from_id: other.id, type: 'OWNS', to_id: facility.id, modality: 'confirmed', properties: { is_current: true } } as typeof like] };
  const claim = change({ links: [{ from: 'larchmoor', type: 'OWNS', to: facility.id, confidence: 'medium', sources: ['s1'] }], dates: [{ entity: facility.id, event_key: 'x', label: 'Shut down', event_type: 'construction', is_target: false, date_precision: 'day', start_date: '2026-12-01', end_date: '2026-12-01', sources: ['s1'] }] });
  const own = (on: typeof kb, part: string) => firstHand(on, claim, factsOf(on, claim).find(f => f.part === part)!, 'https://larchmoornuclear.com/a', true, '');
  assert.ok(own(bare, 'links'), 'nobody else is on file'); assert.ok(!own(owned, 'links'), 'someone else is'); assert.ok(!own(owned, 'dates'), 'nor does it speak for the plant');
  // nor a parent that speaks for its subsidiary, nor whoever owned it once
  const child = { ...claim, links: [{ ...claim.links[0], from: two.find(c => c.id !== 'larchmoor' && c.id !== other.id)?.id ?? kb.entities.filter(e => e.entity_type === 'company' && !['larchmoor', other.id].includes(e.id))[0].id }] }, link = (from: string, to: string, properties: object) => ({ ...like, id: `${from}-${to}`, from_id: from, type: 'OWNS', to_id: to, modality: 'confirmed', properties }) as typeof like;
  const says = (on: typeof kb) => firstHand(on, child, factsOf(on, child).find(f => f.part === 'links')!, 'https://larchmoornuclear.com/a', true, '');
  assert.ok(!says({ ...owned, relationships: [...owned.relationships, link('larchmoor', child.links[0].from, { is_current: true })] }), 'its parent'); assert.ok(!says({ ...owned, relationships: [...owned.relationships, link('larchmoor', facility.id, { is_current: false })] }), 'a former owner');
  assert.ok(says({ ...bare, relationships: [...bare.relationships, link('larchmoor', facility.id, { is_current: true })] }), 'the owner on file');
  // an entry already on file is no way round it
  const mine = { ...link('larchmoor', facility.id, { is_current: false }), id: 'r99999' }, edit = (properties: object, on = { ...owned, relationships: [...owned.relationships, mine] }) => { const c = change({ link_edits: [{ link: mine.id, properties, sources: ['s1'] }] }); return firstHand(on, c, factsOf(on, c).find(f => f.part === 'link_edits')!, 'https://larchmoornuclear.com/a', true, ''); };
  for (const p of [{ is_current: true, end_date: '2040-01-01' }, { ownership_pct: 100, end_date: '2040-01-01' }, { is_current: false, ownership_pct: 100 }]) assert.ok(!edit(p), `an end that is none: ${JSON.stringify(p)}`);
  const runs = { ...bare, relationships: [...bare.relationships, { ...link(other.id, facility.id, { is_current: true }), id: 'r99999' }, { ...link('larchmoor', facility.id, { is_current: true }), type: 'OPERATES' } as typeof like] };
  assert.ok(!edit({ is_current: false }, runs), 'the operator does not end the ownership of another'); assert.ok(!edit({ end_date: '2026-12-01' }, runs));
  for (const p of [{ ownership_pct: 1 }, { is_current: null }, { scope_note: 'Only a small part' }]) assert.ok(!edit(p, runs), `nor cuts it down: ${JSON.stringify(p)}`);
  const softer = change({ link_edits: [{ link: 'r99999', modality: 'potential', sources: ['s1'] }] }); assert.ok(!firstHand(runs, softer, factsOf(runs, softer)[0], 'https://larchmoornuclear.com/a', true, ''), 'nor turns it into a plan');
  // the same said as a new entry
  const anew = (over: object, on: typeof kb) => { const c = change({ links: [{ from: other.id, type: 'OWNS', to: facility.id, confidence: 'medium', sources: ['s1'], ...over }] }); return firstHand(on, c, factsOf(on, c).find(f => f.part === 'links')!, 'https://larchmoornuclear.com/a', true, ''); };
  const operated = { ...bare, relationships: runs.relationships.filter(r => r.id !== 'r99999') };
  // one owner does not speak for the other, whichever way it is sent
  const shared = { ...bare, relationships: [...bare.relationships, { ...link(other.id, facility.id, { is_current: true }), id: 'r99999' }, { ...link('larchmoor', facility.id, { is_current: true }), id: 'r99998' }] };
  for (const properties of [{ is_current: false }, { end_date: '2026-12-01' }, { ownership_pct: 1 }]) assert.ok(!anew({ properties }, shared), `a co-owner: ${JSON.stringify(properties)}`);
  // nor an operator by a date or a status
  const told = change({ dates: [{ entity: facility.id, event_key: 'x', label: 'Acquired by Larchmoor Nuclear', event_type: 'corporate', is_target: false, date_precision: 'day', start_date: '2026-12-01', end_date: '2026-12-01', sources: ['s1'] }], fields: [{ entity: facility.id, field: 'status.ownership_status', from: null, to: 'public', sources: ['s1'] }] });
  for (const part of ['dates', 'fields']) { const f = (on: typeof kb) => firstHand(on, told, factsOf(on, told).find(x => x.part === part)!, 'https://larchmoornuclear.com/a', true, ''); assert.ok(!f(operated), part); assert.ok(f(shared), `an owner: ${part}`); }
  // nor when the sale is said beside something else, or is still a target
  for (const [label, is_target] of [['Acquired by Larchmoor Nuclear, chief executive resigned', false], ['Acquisition by Larchmoor Nuclear closes', true]] as const) {
    const c = change({ dates: [{ entity: facility.id, event_key: 'x', label, event_type: 'corporate', is_target, date_precision: 'day', start_date: '2026-12-01', end_date: '2026-12-01', sources: ['s1'] }] }), f = (on: typeof kb) => firstHand(on, c, factsOf(on, c)[0], 'https://larchmoornuclear.com/a', true, '');
    assert.ok(!f(operated), label); assert.ok(f(shared), label);
  }
  // nor by another word for owning, nor by whoever only bought some of the assets
  assert.ok(!anew({ type: 'CONTROLS', properties: { ownership_pct: 1 } }, shared), 'the same tie under another name');
  const assets = { ...bare, relationships: [...bare.relationships, { ...link('larchmoor', facility.id, { is_current: true }), type: 'ACQUIRED_ASSETS_OF' } as typeof like] };
  assert.ok(!anew({}, assets), 'bought some assets'); for (const part of ['dates', 'fields']) assert.ok(!firstHand(assets, told, factsOf(assets, told).find(x => x.part === part)!, 'https://larchmoornuclear.com/a', true, ''), part);
  for (const on of [runs, operated]) for (const over of [{ properties: { is_current: false } }, { properties: { end_date: '2026-12-01' } }, { modality: 'historical' }, {}]) assert.ok(!anew(over, on), `an operator speaks for an owner: ${JSON.stringify(over)}`);
  assert.ok(!edit({ is_current: true, ownership_pct: 100 }), 'claims it by an edit'); assert.ok(edit({ is_current: false }), 'says it sold'); assert.ok(edit({ ownership_pct: 100 }, { ...bare, relationships: [...bare.relationships, mine] }), 'nobody else is on file');
});

/* ---------- The whole run ---------- */
const PROPOSE = (url: string, quote: string) => ({ title: 'A supply deal', note: 'n', ...none, sources: [source(url, quote)], links: [{ from: two[0].id, type: 'SUPPLIES_EQUIPMENT_TO', to: two[1].id, confidence: 'medium', sources: ['s1'] }] });
const SAYS: Record<string, string> = { [A]: `${two[0].name} will build pumps for ${two[1].name}.`, [B]: `Pumps for ${two[1].name} come from ${two[0].name}, its boss told us.` };
const ask = (stories: object[]): AskClaude => async body => {
  const text = JSON.stringify(body.messages), sys = JSON.stringify(body.system), json = (x: unknown) => ({ stop_reason: 'end_turn' as const, content: [{ type: 'text', text: JSON.stringify(x), citations: null }] as never });
  if (sys.includes('last check')) return json({ verdicts: [{ n: 0, verdict: 'stated', why: 'Yes.' }] });
  if (sys.includes('You choose')) return json({ stories });
  const url = text.includes('its boss told us') ? B : A; return { stop_reason: 'tool_use' as const, content: [{ type: 'tool_use', id: 't', name: 'propose_changes', input: PROPOSE(url, SAYS[url]) }] as never };
};
const found = (url: string): Found => ({ url, title: `Story at ${url}`, date: null, excerpt: '' });
const start = () => { const d = sample(); Object.values(d.kb.sources)[0].url = 'https://dailyatom.test/old'; return memoryStore(d); };
const open = async (u: string) => ({ text: SAYS[u], title: null, date: null, via: 'direct' as const });

test('research: a second page on the same story is read right away, and saves what the first one said', async () => {
  const store = start(), n = (await store.read(config)).kb.relationships.length;
  const r = await research(store, config, { ask: ask([{ best: 0, others: [1], what: 'x', value: 'high' }]), spend: new Spend(), search: async () => [found(A), found(B)], open }, { cents: 1000 });
  const d = await store.read(config); assert.equal(r.pages.length, 2); assert.equal(d.kb.relationships.length, n + 1); assert.equal(d.kb.relationships.at(-1)!.sources.length, 2); assert.deepEqual(d.inbox.held, []);
  const first = d.inbox.pages.find(p => p.id === urlKey(A))!; assert.equal(first.state, 'saved'); assert.match(first.note!, /Confirmed by gridpost\.test/);
});

test('research: the lookup searches for the second source, even among pages passed over before', async () => {
  const store = start(); await research(store, config, { ask: ask([{ best: 0, others: [], what: 'x', value: 'high' }]), spend: new Spend(), search: async () => [found(A), found(B)], open }, { cents: 1000 });
  let d = await store.read(config); assert.equal(d.inbox.held.length, 1); assert.equal(d.inbox.pages.find(p => p.id === urlKey(B))!.state, 'skipped');
  const asked: string[] = []; await research(store, config, { ask: ask([{ best: 0, others: [], what: 'x', value: 'high' }]), spend: new Spend(), search: async q => { asked.push(q.key); return q.key.startsWith('confirm:') ? [found(A), found(B)] : []; }, open }, { cents: 1000, gaps: true });
  d = await store.read(config); assert.match(asked[0], /^confirm:/); assert.deepEqual(d.inbox.held, []); assert.equal(d.inbox.pages.filter(p => p.id === urlKey(B)).length, 1); assert.equal(d.kb.relationships.at(-1)!.sources.length, 2);
});

test('research: what nobody confirms is left out after a month, with the reason', async () => {
  const store = start(); await research(store, config, { ask: ask([{ best: 0, others: [], what: 'x', value: 'high' }]), spend: new Spend(), search: async () => [found(A)], open }, { cents: 1000 });
  let d = await store.read(config); assert.equal(d.inbox.held.length, 1);
  await store.write(config, d.version, { inbox: { ...d.inbox, held: d.inbox.held.map(h => ({ ...h, at: '2026-01-01T00:00:00.000Z' })) } }, 'Later');
  await research(store, config, { ask: ask([]), spend: new Spend(), search: async () => [], open }, { cents: 1000 });
  d = await store.read(config); assert.deepEqual(d.inbox.held, []); assert.match(d.inbox.pages.find(p => p.id === urlKey(A))!.note!, /No second source/);
});

/* ---------- The supply lines ---------- */
const at = (cursors: Record<string, string> = {}, checked: (typeof EMPTY)['checked'] = {}) => { const d = sample(); return join(config, { ...d, inbox: { ...d.inbox, cursors }, picks: { ...d.picks, coverage: { ...EMPTY, checked } } }); };
test('the lookup asks for the link a supply line lacks, on both sides', () => {
  const all = missing(at(), TODAY); assert.ok(all.some(x => x.side === 'suppliers')); assert.ok(all.some(x => x.side === 'customers')); assert.ok(all[0].stops > 0); assert.ok(all.every((x, i) => !i || all[i - 1].stops >= x.stops));
  const l = lookups(at(), TODAY); assert.ok(l.length && l.length <= 4); assert.ok(l.every(x => x.query.key.startsWith('chain:') && /supplies|buys/.test(x.question)));
});
test('a hole looked for rests for months, then is looked for again; one that needs nobody never is', () => {
  const x = missing(at(), TODAY)[0], has = (i: ReturnType<typeof at>, day = TODAY) => missing(i, day).some(y => y.key === x.key);
  assert.ok(!has(at({ [x.key]: TODAY }), '2027-03-01')); assert.ok(has(at({ [x.key]: TODAY }), '2027-05-01'));
  const none = at({}, { [x.entity]: { at: TODAY, none: { [x.side]: 'Looked.' } } }); assert.ok(!has(none)); assert.ok(has(none, '2027-05-01'));
  assert.ok(!has(at({}, { [x.entity]: { at: TODAY, na: { [x.side]: 'Needs none.' } } }), '2027-05-01'));
});
test('a search that found nobody is noted once its pages have been read', () => {
  const x = missing(at(), TODAY).find(y => y.side === 'customers')!, i = at({ [x.key]: TODAY });
  assert.equal(foundNobody(i, TODAY), null); assert.match(foundNobody(i, '2026-12-26')![x.entity].none!.customers, /No page named one/);
});
