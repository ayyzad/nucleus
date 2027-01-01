/** The update path: changes in, gate, store, checks and the Ask page's reading of a session. No network. */
import { generateKeyPairSync, sign } from 'node:crypto';
import assert from 'node:assert/strict';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join as path } from 'node:path';
import { test } from 'node:test';
import { getIndustry } from '@/industries';
import { join, type Industry } from '@/industries/types';
import { BASE_PATH, full } from '@/lib/site';
import { applyChangeset, ChangesetError, urlKey } from '@/lib/updates/apply';
import { NextRequest } from 'next/server';
import { proxy } from '@/proxy';
import { authMode, COOKIE, cronOk, HINT, isAdmin, localPath, newToken, passwordOk, readNeedsPassword, sameOrigin, senderOk, tokenOk, tries } from '@/lib/updates/auth';
import { openCalls, readState, review } from '@/lib/updates/ask';
import { fold, runChecks, sameName, type Get } from '@/lib/updates/checks';
import { parseDataset } from '@/lib/updates/gate';
import { diff } from '@/lib/updates/pg';
import { parseChangeset } from '@/lib/updates/proposal';
import { checkQuotes, isPrivate, quoteInPage, readText } from '@/lib/updates/quotes';
import { dryRun, save } from '@/lib/updates/save';
import { asFile, fileStore, StaleError } from '@/lib/updates/store';
import type { Changeset, Inbox } from '@/lib/updates/types';
import { config, ind as filled, sample } from './data';

const NOW = '2027-01-05T12:00:00.000Z', EMPTY: Inbox = { runs: [], cursors: {}, signals: [], pages: [], held: [] };
const ind: Industry = { ...filled, inbox: EMPTY }, snap = { ...sample(), inbox: EMPTY };
const src = (ref = 's1', url = 'https://example.com/new') => ({ ref, url, title: 'Page', publisher: 'Example', published_date: '2027-01-04', source_type: 'press_release', quote: 'words that are on the page' });
const change = (x: object): Changeset => parseChangeset({ title: 'A test change', note: '', sources: [src()], ...x });
const problems = (f: () => unknown) => { try { f(); } catch (e) { if (e instanceof ChangesetError) return e.problems.join('\n'); throw e; } return ''; };

test('a change adds a person and their deal, and the input is left alone', () => {
  const before = JSON.stringify(ind.kb), round = ind.kb.entities.find(e => e.entity_type === 'financing_round')!.id;
  const out = dryRun(config, snap, change({
    entities: [{ id: 'test_person', name: 'Test Person', entity_type: 'person', roles: ['investor'], sources: ['s1'] }],
    links: [{ from: 'test_person', type: 'PARTICIPATES_IN_FINANCING', to: round, confidence: 'high', properties: { role_title: 'Own money' }, sources: ['s1'] }],
  }), 'ask', NOW);
  assert.equal(JSON.stringify(ind.kb), before);
  assert.equal(out.kb.entities.length, ind.kb.entities.length + 1);
  assert.equal(out.kb.meta.counts.sources, Object.keys(out.kb.sources).length);
  assert.equal(out.entry.evidence[0].quote, 'words that are on the page');
  const s = out.kb.sources[out.entry.touched.sources[0]];
  assert.ok(s && out.kb.relationships.at(-1)!.sources.includes(s.id));
});

test('the same link again adds its source instead of a copy', () => {
  const r = ind.kb.relationships.find(x => x.type === 'WORKS_AT' && x.properties.role_title && x.modality === 'confirmed')!;
  const out = applyChangeset(ind.kb, change({ links: [{ from: r.from_id, type: 'WORKS_AT', to: r.to_id, confidence: 'low', properties: { role_title: 'Another title' }, sources: ['s1'] }] }), 'ask', NOW);
  const now = out.kb.relationships.find(x => x.id === r.id)!;
  assert.equal(out.kb.relationships.length, ind.kb.relationships.length);
  assert.equal(now.properties.role_title, r.properties.role_title); assert.equal(now.confidence, r.confidence); assert.equal(now.sources.length, r.sources.length + 1);
});

test('a place can be set where none was on file, and a bad country code is refused', () => {
  const kb = structuredClone(ind.kb), e = kb.entities.find(x => x.entity_type === 'company')!;
  e.location = null;
  const set = (to: string) => applyChangeset(kb, change({ fields: [{ entity: e.id, field: 'location.country_code', from: null, to, sources: ['s1'] }] }), 'ask', NOW);
  assert.deepEqual(set('GB').kb.entities.find(x => x.id === e.id)!.location, { city: null, region_or_state: null, country_code: 'GB', scope_note: null });
  assert.equal(e.location, null);
  assert.match(problems(() => set('Britain')), /two-letter country code/);
});

test('a removal keeps what the link said and why it went', () => {
  const r = ind.kb.relationships[0], out = applyChangeset(ind.kb, change({ removals: [{ link: r.id, why: 'The page does not say this', sources: ['s1'] }] }), 'ask', NOW);
  assert.ok(!out.kb.relationships.some(x => x.id === r.id));
  assert.deepEqual(out.entry.removed, [{ id: r.id, from: r.from_id, type: r.type, to: r.to_id, why: 'The page does not say this' }]);
});

test('bad changes are refused with reasons', () => {
  assert.match(problems(() => change({ links: [{ from: 'a', type: 'B', to: 'c', sources: ['s1'] }] })), /confidence/);
  assert.match(problems(() => change({ surprise: 1 })), /surprise/);
  assert.match(problems(() => dryRun(config, snap, change({ links: [{ from: 'junipence', type: 'OWNS', to: 'nobody', confidence: 'high', sources: ['s1'] }] }), 'ask', NOW)), /nobody/);
  assert.match(problems(() => dryRun(config, snap, change({ links: [{ from: 'junipence', type: 'INVENTED_TYPE', to: 'hazelquill', confidence: 'high', sources: ['s1'] }] }), 'ask', NOW)), /INVENTED_TYPE|allowed/);
  assert.match(problems(() => dryRun(config, snap, change({ links: [{ from: 'junipence', type: 'OWNS', to: 'hazelquill', confidence: 'high', sources: ['s9'] }] }), 'ask', NOW)), /s9/);
  assert.match(problems(() => dryRun(config, snap, change({ fields: [{ entity: 'elmhollow', field: 'listing.ticker', from: 'WRONG', to: 'X', sources: ['s1'] }] }), 'ask', NOW)), /ZZELM/);
  const cs = change({ fields: [{ entity: 'elmhollow', field: 'status.status_note', to: 'x', sources: ['s1'] }] });
  cs.sources[0].check = 'missing';
  assert.match(problems(() => dryRun(config, snap, cs, 'ask', NOW)), /not on the page/);
});

test('a page already cited keeps its number', () => {
  const s = ind.kb.sources['web:3'];
  const out = applyChangeset(ind.kb, { ...change({ fields: [{ entity: 'elmhollow', field: 'status.status_note', to: 'x', sources: ['s1'] }] }), sources: [src('s1', `${s.url!.replace('https://', 'http://www.')}?utm_source=x#top`) as Changeset['sources'][0]] }, 'ask', NOW);
  assert.equal(Object.keys(out.kb.sources).length, Object.keys(ind.kb.sources).length);
  assert.equal(urlKey('https://www.a.com/b/?utm_medium=1'), urlKey('http://a.com/b'));
});

test('quotes: found, missing, unreadable', async () => {
  const page = `<html><script>var x="nope"</script><body><p>Junipence raised <b>$300&nbsp;million</b> in a Series&#160;D, led by Finn&rsquo;s fund.</p>${'<p>filler text here</p>'.repeat(60)}</body></html>`;
  assert.equal(quoteInPage(page, 'raised $300 million in a Series D, led by Finn’s fund'), 'found');
  assert.equal(quoteInPage(page, 'Junipence raised $300 million ... Finn\'s fund'), 'found');
  assert.equal(quoteInPage(page, 'Junipence raised $400 million'), 'missing');
  assert.equal(quoteInPage('<html><body>Please enable JavaScript</body></html>', 'Junipence raised $300 million'), 'unread');
  assert.deepEqual((await Promise.all([10, 5000].map(n => readText(new Response('x'.repeat(100)), n)))).map(x => x.cut), [true, false]);
  const out = await checkQuotes(change({}).sources, async () => q => (q.startsWith('words') ? 'found' : 'missing'));
  assert.equal(out[0].check, 'found');
  for (const ip of ['127.0.0.1', '10.1.1.1', '169.254.169.254', '172.20.0.1', '192.168.1.1', '::1', 'fd00::1', '::ffff:10.0.0.1']) assert.ok(isPrivate(ip), ip);
  for (const ip of ['8.8.8.8', '2606:4700::1111']) assert.ok(!isPrivate(ip), ip);
});

test('who sends new data can say so, and nobody else', () => {
  const t0 = Date.parse(NOW), pair = generateKeyPairSync('ed25519'), key = pair.publicKey.export({ format: 'der', type: 'spki' }).toString('base64');
  const signed = (at: number, by = pair.privateKey) => `Signed ${at}.${sign(null, Buffer.from(`show new ${at}`), by).toString('base64url')}`, good = signed(t0);
  assert.ok(senderOk(good, key, t0)); assert.ok(senderOk(good, key, t0 + 60_000));
  for (const now of [t0 + 6 * 60_000, t0 - 6 * 60_000]) assert.ok(!senderOk(good, key, now));
  assert.ok(!senderOk(signed(t0, generateKeyPairSync('ed25519').privateKey), key, t0)); assert.ok(!senderOk(good.replace(String(t0), String(t0 + 1)), key, t0));
  for (const h of [null, '', 'Signed', 'Bearer undefined', `${good}a`]) assert.ok(!senderOk(h, key, t0), String(h));
  assert.ok(!senderOk(good, '', t0)); assert.ok(!senderOk(good, 'not a key', t0));
});

test('sign-in', () => {
  const env = (x: object) => x as NodeJS.ProcessEnv, on = env({ NODE_ENV: 'production', APP_PASSWORD: 'correct horse battery' }), t0 = Date.parse(NOW);
  assert.equal(authMode(env({ NODE_ENV: 'production' })), 'off'); assert.equal(authMode(env({ NODE_ENV: 'development' })), 'open'); assert.equal(authMode(env({ NODE_ENV: 'development', APP_PASSWORD: 'short' })), 'off');
  assert.ok(passwordOk('correct horse battery', on)); assert.ok(!passwordOk('wrong', on)); assert.ok(!passwordOk('', env({ NODE_ENV: 'production' })));
  const t = newToken(t0, on);
  assert.ok(tokenOk(t, t0, on)); assert.ok(!tokenOk(t, t0 + 31 * 86_400_000, on)); assert.ok(!tokenOk(undefined, t0, on)); assert.ok(!tokenOk(`${Number(t.split('.')[0]) + 9}.${t.split('.')[1]}`, t0, on));
  assert.ok(!tokenOk(t, t0, env({ NODE_ENV: 'production', APP_PASSWORD: 'another password' })));
  assert.ok(readNeedsPassword(env({ NODE_ENV: 'production', DATABASE_URL: 'x' }))); assert.ok(!readNeedsPassword(env({ NODE_ENV: 'production', DATABASE_URL: 'x', PUBLIC_SITE: '1' }))); assert.ok(!readNeedsPassword(env({ NODE_ENV: 'production' })));
  const cron = env({ CRON_SECRET: 'a secret of enough length' });
  assert.ok(cronOk('Bearer a secret of enough length', cron)); assert.ok(!cronOk('Bearer other', cron)); assert.ok(!cronOk(null, cron)); assert.ok(!cronOk('Bearer ', env({ CRON_SECRET: '' }))); assert.ok(!cronOk('Bearer undefined', env({})));
  assert.deepEqual(['/nuclear/ask', '//evil.com', '/\\evil.com', 'https://evil.com', undefined].map(localPath), ['/nuclear/ask', '/', '/', '/', '/']);
  // shown as a part of another site: the browser is there, and what is asked of comes in under this site's own name
  const via = { origin: 'https://front.com', host: 'a.com' }; assert.ok(sameOrigin(new Headers({ ...via, 'sec-fetch-site': 'same-origin' }))); assert.ok(sameOrigin(new Headers({ ...via, 'x-forwarded-host': 'front.com' })));
  for (const from of ['same-site', 'cross-site', 'none']) assert.ok(!sameOrigin(new Headers({ origin: 'https://a.com', host: 'a.com', 'sec-fetch-site': from })), from);
  assert.ok(sameOrigin(new Headers({ origin: 'https://a.com', host: 'a.com' }))); assert.ok(!sameOrigin(new Headers({ origin: 'https://b.com', host: 'a.com' }))); assert.ok(!sameOrigin(new Headers({ host: 'a.com' })));
});

test('the site lives under one path, and the scheduler, which adds nothing itself, asks there', () => {
  const { crons } = JSON.parse(readFileSync('vercel.json', 'utf8')) as { crons: { path: string }[] };
  assert.ok(crons.length > 5); for (const c of crons) assert.ok(c.path.startsWith(full('/api/cron/')), c.path);
  assert.notEqual(COOKIE, HINT, 'one tells the server, the other only the page');
});

test('admin: its addresses are recognised, and wrong passwords close sign-in for a while', () => {
  assert.deepEqual(['/admin', '/admin/', '/nuclear/admin', '/nuclear/admin/ask', '/', '/nuclear', '/nuclear/updates', '/nuclear/entities/admin', '/nuclear/administration', '/login'].map(isAdmin), [true, true, true, true, false, false, false, false, false, false]);
  const t0 = Date.parse(NOW);
  for (let i = 0; i < 10; i++) { assert.ok(tries('a', t0).left() > 0); tries('a', t0).failed(); }
  assert.equal(tries('a', t0 + 60_000).left(), 0); assert.equal(tries('b', t0).left(), 10); assert.equal(tries('a', t0 + 16 * 60_000).left(), 10);
  tries('b', t0).failed(); tries('b', t0).clear(); assert.equal(tries('b', t0).left(), 10);
});

test('addresses: on a public site only admin asks for the password', () => {
  const was = { ...process.env }; Object.assign(process.env, { NODE_ENV: 'production', APP_PASSWORD: 'correct horse battery', DATABASE_URL: 'x', PUBLIC_SITE: '1' });
  try {
    const at = (path: string, cookie?: string) => { const r = proxy(new NextRequest(`https://site.test${path}`, { ...(cookie ? { headers: { cookie } } : {}), nextConfig: { basePath: BASE_PATH } })); return r.headers.get('location') ?? r.headers.get('x-middleware-rewrite') ?? r.status; };
    assert.deepEqual(['/', '/?topic=haleu', '/nuclear', '/nuclear?topic=haleu', '/nuclear/map', '/research', '/research/ideas?view=all', '/research/search-index'].map(p => at(p)), Array(8).fill(200));
    assert.equal(at('/nuclear/admin'), 'https://site.test/login?next=%2Fnuclear%2Fadmin'); assert.equal(at('/admin'), 'https://site.test/login?next=%2Fadmin');
    assert.equal(at('/nuclear/admin', 'nucleus_owner=1'), 'https://site.test/login?next=%2Fnuclear%2Fadmin', 'the plain cookie opens nothing');
    assert.equal(at('/research/admin'), 'https://site.test/login?next=%2Fresearch%2Fadmin'); assert.equal(at(full('/nuclear/admin?a=1')), `https://site.test${BASE_PATH}/login?next=%2Fnuclear%2Fadmin%3Fa%3D1`, 'the way to sign in stays under the site’s own path');
    assert.deepEqual(['/nuclear/admin', '/research/admin'].map(p => at(p, `${COOKIE}=${newToken()}`)), [200, 200]);
    delete process.env.PUBLIC_SITE; assert.equal(at('/'), 'https://site.test/login'); assert.equal(at('/research/ideas?view=all'), 'https://site.test/login?next=%2Fresearch%2Fideas%3Fview%3Dall'); assert.equal(at('/api/desk'), 401);
    delete process.env.DATABASE_URL; assert.equal(at('/research'), 200, 'without a database there is only the sample');
  } finally { for (const k of Object.keys(process.env)) if (!(k in was)) delete process.env[k]; Object.assign(process.env, was); }
});

/** A folder with data of its own, the way a copy of this project looks once data is loaded. */
const folder = async (fn: (root: string) => Promise<void>, own = true) => {
  const root = mkdtempSync(path(tmpdir(), 'nucleus-'));
  try { cpSync('sample', path(root, 'sample'), { recursive: true }); if (own) { mkdirSync(path(root, 'data')); cpSync('sample/nuclear.json', path(root, 'data', 'nuclear.json')); } await fn(root); }
  finally { rmSync(root, { recursive: true }); }
};
const note = (to = 'Checked') => change({ fields: [{ entity: 'elmhollow', field: 'status.status_note', to, sources: ['s1'] }] });
const ask = { question: 'Q?', answer: 'A.', about: ['elmhollow'], session: 'x', turn: 0 };

test('files: a save writes data, log and answer together, and the same answer only once', () => folder(async root => {
  const store = fileStore(root), old = await store.read(config), { applied } = await save(store, config, { origin: 'ask', change: note(), analysis: ask }, NOW), now = await store.read(config);
  assert.equal(now.kb.entities.find(e => e.id === 'elmhollow')!.status.status_note, 'Checked'); assert.equal(now.kb.meta.as_of, '2027-01-05');
  assert.equal(now.log.changes.length, old.log.changes.length + 1); assert.equal(now.log.analyses[0].change, applied!.entry.id); assert.deepEqual(now.picks, old.picks);
  await assert.rejects(save(store, config, { origin: 'ask', change: note('Again'), analysis: ask }, NOW), /already been saved/);
  await assert.rejects(store.write(config, old.version, { inbox: EMPTY }, 'late'), StaleError);
}));

test('files: several saves at once all count, and none writes over another', () => folder(async root => {
  const store = fileStore(root), old = await store.read(config), n = 6;
  await Promise.all(Array.from({ length: n }, (_, i) => save(store, config, { origin: 'ask', change: note(`Note ${i}`) }, NOW)));
  assert.equal((await store.read(config)).log.changes.length, old.log.changes.length + n);
}));

test('files: the sample is read when there is nothing else, and never written to', () => folder(async root => {
  const store = fileStore(root), [held] = await store.list();
  assert.deepEqual([held.industry, held.sample], ['nuclear', true]);
  await assert.rejects(save(store, config, { origin: 'ask', change: note() }, NOW), /sample/);
  await store.create(config, sample());
  assert.equal((await store.list())[0].sample, false); await assert.rejects(store.create(config, sample()), /already/);
  assert.match((await fileStore(root, true).blocked())!, /DATABASE_URL/); // a deployed site needs a database to keep anything
}, false));

test('a file that does not fit is refused with reasons', () => {
  const good = JSON.parse(asFile('nuclear', sample())), bad = (f: (x: typeof good) => void) => { const x = structuredClone(good); f(x); return problems(() => parseDataset(x, getIndustry)); };
  assert.equal(parseDataset(good, getIndustry).ind.slug, 'nuclear');
  assert.match(bad(x => { x.industry = 'cheese'; }), /cheese/); assert.match(bad(x => { delete x.picks; }), /picks/); assert.match(bad(x => { x.extra = 1; }), /additional/);
  assert.match(bad(x => { x.kb.relationships[0].to_id = 'nobody'; }), /nobody/); assert.match(bad(x => { x.kb.entities[0].surprise = 1; }), /surprise/); assert.match(bad(x => { x.kb.sources['web:1'].url = 'javascript:alert(1)'; }), /not a web address/); assert.match(bad(x => { x.inbox.signals[0].url = 'javascript:alert(1)'; }), /signals\/0\/url/);
});

test('rows: adding one touches one', () => {
  const rows = (ids: string[]) => ids.map(id => [id, { id }] as [string, unknown]), text = (id: string) => JSON.stringify({ id }), have = [{ id: 'a', pos: 0, text: text('a') }, { id: 'b', pos: 1, text: text('b') }];
  assert.deepEqual(diff(have, rows(['a', 'b'])), { put: [], gone: [], now: have });
  assert.deepEqual(diff(have, rows(['a', 'b', 'c'])).put, [{ id: 'c', pos: 2, text: text('c') }]);
  assert.deepEqual(diff(have, rows(['c', 'b', 'a']), true).put, [{ id: 'c', pos: 2, text: text('c') }]); // newest first
  assert.deepEqual(diff(have, rows(['b'])), { put: [], gone: ['a'], now: [have[1]] });
  assert.deepEqual(diff(have, rows(['b', 'a'])).put, [{ id: 'a', pos: 2, text: text('a') }]);
});

/** Stand-ins with the shape each register documents. */
const registers = (o: { down?: string; exchange?: string } = {}): { get: Get; urls: string[] } => {
  const urls: string[] = [];
  return { urls, get: async (url, init) => {
    urls.push(`${url}${init?.body ?? ''}`);
    if (o.down && url.includes(o.down)) throw new Error(`${o.down} answered 503`);
    if (url.includes('company_tickers_exchange')) return { fields: ['cik', 'name', 'ticker', 'exchange'], data: [[2, 'Cedarfen Enrichment Inc.', 'ZZCED', o.exchange ?? 'NYSE'], [99, 'Somebody Else Corp', 'ZZALD', 'Nasdaq'], [1, 'Kernels and Coatings, Inc.', 'ZZELM', 'NYSE'], [1234, 'Firlode Fuel, Inc.', 'ZZFIR', 'NYSE']] };
    if (url.includes('efts.sec.gov')) return { hits: { hits: [['JUNIPENCE 4 Apr 2026 a Series of Sample Funds LLC  (CIK 0000000077)', '0000000077', '0000000077-27-000001'], ['Unrelated Realty Fund 1 LP  (CIK 0000000088)', '0000000088', '0000000088-27-000001']].map(([n, cik, adsh]) => ({ _source: { ciks: [cik], display_names: [n], file_date: '2027-01-04', form: 'D', adsh } })) } };
    if (url.includes('submissions') && !url.includes('CIK0000000002')) return { name: 'Other', filings: { recent: { accessionNumber: [], filingDate: [], form: [], primaryDocument: [], items: [] } } };
    if (url.includes('submissions')) return { name: 'Cedarfen Enrichment Inc.', filings: { recent: { accessionNumber: ['0001-27-000002', '0001-27-000001', '0001-20-000001'], filingDate: ['2027-01-04', '2027-01-03', '2020-01-01'], form: ['8-K', '4', '8-K'], primaryDocument: ['a.htm', 'b.htm', 'c.htm'], items: ['1.01,9.01', '', '8.01'] } } };
    if (url.includes('federalregister')) return { count: 1, results: [{ document_number: '2027-00001', title: 'Notice about TRISO', type: 'Notice', publication_date: '2027-01-04', html_url: 'https://www.federalregister.gov/d/2027-00001', agencies: [{ name: 'Nuclear Regulatory Commission', raw_name: 'NRC' }] }] };
    if (url.includes('usaspending')) return { results: [{ 'Award ID': 'A1', 'Recipient Name': 'CEDARFEN ENRICHMENT INC.', 'Award Amount': 1500000, 'Start Date': '2027-01-02', 'Awarding Agency': 'Department of Energy', Description: 'x', generated_internal_id: 'CONT_1' }, { 'Award ID': 'A2', 'Recipient Name': 'CEDARFENCE PAINT', 'Award Amount': 5, 'Start Date': '2027-01-02', 'Awarding Agency': 'GSA', Description: null, generated_internal_id: 'CONT_2' }] };
    throw new Error(`unexpected ${url}`);
  } };
};

const over = (inbox: Inbox, kb = ind.kb): Industry => ({ ...ind, kb, inbox });
const pass = async (i: Industry, o: Omit<Parameters<typeof runChecks>[1], 'now'>) => { const out = await runChecks(i, { now: NOW, status: async () => 200, ...o }); return { out, changes: out.flatMap(x => x.change ?? []), inbox: fold(i.inbox, i.kb, out, NOW.slice(0, 10)) }; };

test('checks: new items once, only for the right company', async () => {
  const a = registers(), first = await pass(ind, { get: a.get });
  assert.ok(first.out.every(x => x.run.ok));
  const of = (c: string) => first.inbox.signals.filter(s => s.check === c);
  assert.deepEqual(of('filings').map(s => [s.entity, s.title]), [['cedarfen', 'Cedarfen Enrichment filed Form 8-K: entered a material agreement']]);
  assert.deepEqual(of('offerings').map(s => [s.entity, s.title]), [['junipence', 'JUNIPENCE 4 Apr 2026 a Series of Sample Funds LLC filed Form D']]); // the realty fund only mentions the phrase
  assert.equal(of('notices').length, 1); assert.deepEqual(of('awards').map(s => s.id), ['awards:CONT_1']);
  assert.ok(of('listings').some(s => s.id === 'listings:gone:aldermoss:ZZALD')); // the ticker is there, under another company
  assert.ok(of('listings').some(s => s.id === 'listings:new:firlode:ZZFIR')); // private here, listed there
  assert.ok(!of('listings').some(s => s.entity === 'elmhollow')); // files under another name: matched by its SEC number
  assert.deepEqual(of('dates').map(s => s.id), ['dates:fir_plant_d01']);
  const again = await pass(over(first.inbox), { get: a.get, force: true });
  assert.ok(again.out.every(x => x.run.ok && x.run.found === 0)); assert.equal(again.inbox.signals.length, first.inbox.signals.length);
  const n = a.urls.length; assert.deepEqual((await pass(over(first.inbox), { get: a.get })).out, []); assert.equal(a.urls.length, n); // nothing due
});

test('checks: a register that is down keeps its place and does not stop the rest', async () => {
  const r = await pass(ind, { get: registers({ down: 'federalregister' }).get });
  assert.deepEqual(r.out.filter(x => !x.run.ok).map(x => x.run.check), ['notices']); assert.equal(r.inbox.cursors.notices, undefined); assert.equal(r.inbox.cursors.filings, '2027-01-05');
});

test('checks: a moved exchange becomes a change that passes the gate', async () => {
  const go = (i: Industry) => pass(i, { only: ['listings'], get: registers({ exchange: 'Nasdaq' }).get }), r = await go(ind);
  assert.equal(r.changes.length, 1);
  const { kb } = dryRun(config, snap, r.changes[0], 'check', NOW);
  assert.equal(kb.entities.find(e => e.id === 'cedarfen')!.listing!.exchange, 'NASDAQ'); assert.equal((await go(over(EMPTY, kb))).changes.length, 0);
});

test('checks: gone pages are reported, blocked ones are not, and every page gets its turn in a week', async () => {
  const kb = structuredClone(ind.kb); for (let i = 1; i <= 8; i++) kb.sources[`web:${i}`].url = `https://example.com/${i}`;
  const status = async (u: string) => (u.endsWith('/1') ? 404 : u.endsWith('/2') ? 403 : 200), gone = (i: Inbox) => i.signals.map(s => s.id);
  let { inbox } = await pass(over(EMPTY, kb), { only: ['links'], all: true, status });
  assert.deepEqual(gone(inbox), ['links:web:1']);
  const opened: string[] = [];
  for (let d = 5; d < 12; d++) {
    const now = `2027-01-${String(d).padStart(2, '0')}T12:00:00.000Z`, i = over(inbox, kb);
    inbox = fold(inbox, kb, await runChecks(i, { now, only: ['links'], force: true, status: async u => { opened.push(u); return status(u); } }), now.slice(0, 10));
    assert.deepEqual(gone(inbox), ['links:web:1'], now); // still said on the days it is not opened
  }
  assert.equal(opened.length, 8); assert.equal(new Set(opened).size, 8);
});

test('company names match across spellings and nothing looser', () => {
  assert.ok(sameName('Elmhollow Fuel, Inc.', 'Elmhollow Fuel')); assert.ok(sameName('FIR-LODE, LLC', 'Fir-lode')); assert.ok(!sameName('Cedarfen', 'Cedarfence Paint')); assert.ok(!sameName('Inc', 'Corp'));
});

const text = (t: string) => [{ type: 'text', text: t }];
const ev = (x: object) => x as unknown as Parameters<typeof readState>[1][number];
const proposal = { title: 'Status note', note: 'Because', sources: [src()], fields: [{ entity: 'elmhollow', field: 'status.status_note', to: 'Checked', sources: ['s1'] }] };

test('Ask: proposals are reviewed, never saved, and bad ones go back', async () => {
  const quotes = (check: 'found' | 'missing') => async (s: Changeset['sources']) => s.map(x => ({ ...x, check }));
  const good = await review(config, snap, proposal, NOW, quotes('found'));
  assert.equal(good.accepted, true); assert.deepEqual(good.quotes, { s1: 'found' });
  assert.match((await review(config, snap, proposal, NOW, quotes('missing'))).problems!.join(), /not on the page/);
  assert.equal((await review(config, snap, { nonsense: true }, NOW)).accepted, false);
});

test('Ask: a session log becomes what the page shows', () => {
  const call = ev({ id: 'e4', type: 'agent.custom_tool_use', name: 'propose_changes', input: proposal, evaluated_permission: 'allow' });
  const log = [
    ev({ id: 'e1', type: 'user.message', content: [...text('context for the agent'), ...text('What changed at Elmhollow?')] }),
    ev({ id: 'e2', type: 'agent.message', content: text('Looking.') }),
    ev({ id: 'e3', type: 'agent.tool_use', name: 'web_fetch', input: { url: 'https://example.com/x' }, evaluated_permission: 'allow' }), call,
  ];
  let s = readState('x', log, { status: 'running' });
  assert.equal(s.status, 'working'); assert.equal(s.turns[0].question, 'What changed at Elmhollow?'); assert.equal(s.turns[0].answer, null); assert.deepEqual(openCalls(log).map(c => c.id), ['e4']);
  const done = [...log, ev({ id: 'e5', type: 'user.custom_tool_result', custom_tool_use_id: 'e4', content: text(JSON.stringify({ accepted: true, quotes: { s1: 'found' } })) }),
    ev({ id: 'e6', type: 'agent.message', content: text('Nothing much.') }), ev({ id: 'e7', type: 'session.status_idle', stop_reason: { type: 'end_turn' } })];
  s = readState('x', done, { status: 'idle', usage: { list_cost: { amount: '42' } } });
  assert.equal(s.status, 'done'); assert.equal(s.turns[0].answer, 'Nothing much.'); assert.equal(s.turns[0].proposal!.change.fields[0].to, 'Checked'); assert.equal(s.costUsd, 0.42);
  assert.deepEqual(s.turns[0].steps.map(x => x.kind), ['open', 'propose', 'note']); assert.deepEqual(openCalls(done), []);
  const held = [log[0], ev({ id: 'e9', type: 'agent.tool_use', name: 'web_search', input: { query: 'q' }, evaluated_permission: 'ask' })];
  assert.deepEqual(readState('x', held, { status: 'idle' }).asks.map(a => a.id), ['e9']);
  assert.equal(readState('x', [log[0], ev({ id: 'z', type: 'session.status_idle', stop_reason: { type: 'refusal' } })], { status: 'idle' }).status, 'refused');
});
