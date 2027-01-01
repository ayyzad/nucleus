/** Facts that a program read out of articles: the list of all of them, and those that speak to one item. They never count toward a grade. */
import Link from 'next/link';
import { hostOf } from '@/lib/desk/model';
import { within } from '@/lib/explore/menu';
import type { IconName } from '@/lib/explore/icons';
import { itemOf, themeAt, type Group, type Item } from '@/lib/explore/model';
import { go, to, type Scope } from '@/lib/explore/scope';
import { isFit, PAGE, pageOf, sum, type Want } from '@/lib/found/pick';
import type { Found, Origin } from '@/lib/found/store';
import { foundMonths } from '@/lib/live';
import { Book, day } from './build';
import { choice, Frame, None, Tabs, type Tab } from './Lists';
import { Rows, type Cell, type Col, type RowOf } from './live';
import { Bands, Wide } from './Page';
import { Head } from './parts';
import { When } from './When';

type Query = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
const KINDS: [id: string, one: string, many: string][] = [['event', 'News', 'News'], ['deal', 'Deal', 'Deals'], ['plan', 'Plan', 'Plans'], ['number', 'Number', 'Numbers'], ['rule', 'Rule', 'Rules'], ['forecast', 'Forecast', 'Forecasts'], ['view', 'Opinion', 'Opinions'], ['claim', 'Claim', 'Claims']];
/** The database writes belief/oil, the pages belief:oil. */
const aboutOf = (s: Scope, f: Found) => { const k = f.side && f.about?.replace('/', ':'); return k && s.x.item.has(k) ? k : undefined; };

/** How well each is sourced. Gray, because it says nothing about investing. An opinion or forecast is one whatever else is known about it, and looks like no fact. */
const SURE: Record<NonNullable<Found['sourcing']>, [word: string, icon: IconName, tone: Group | 'thin']> = { official: ['Official', 'gov', 'facts'], confirmed: ['Confirmed', 'check', 'facts'], one_source: ['One source', 'fact', 'thin'], opinion: ['Opinion', 'belief', 'comp'] };
function sure(f: Found): Cell | undefined {
  const ahead = f.kind === 'forecast', of = ahead || f.kind === 'view' ? 'opinion' : f.sourcing; if (!of) return undefined;
  const [word, icon, tone] = SURE[of], why = f.why ?? (of === 'opinion' ? `What somebody ${ahead ? 'expects' : 'thinks'}, not a fact` : f.kind === 'claim' ? 'This is about who said it, not about whether it is true' : undefined);
  return { t: 'badge', v: ahead ? 'Forecast' : word, mark: ahead ? 'forecast' : icon, tone, more: why };
}
const roleOf = (o: Origin) => (o.role === 'official' ? 'Official source' : o.role === 'copy' ? (o.origin ? `From ${o.origin}` : 'Reprint') : undefined);

/** `self` is the item whose page it is on: then the column says only which side a fact is on. */
function FoundTable({ s, facts, self }: { s: Scope; facts: Found[]; self?: string }) {
  const book = new Book(s), { x } = s, rated = facts.some(f => f.sourcing);
  const rows = facts.map((f): RowOf => {
    const [first] = f.from, from = f.from.map(o => ({ url: o.url, host: hostOf(o.url), title: o.title, quote: o.quote, as: roleOf(o) })), who = f.who_id && itemOf(x, f.who_id), about = aboutOf(s, f), agrees = f.side === 'same', word = agrees ? 'Agrees' : 'Conflicts', mark = agrees ? 'supports' : 'contradicts', tone = agrees ? 'agree' : 'disagree';
    const says: Cell = { t: 'text', v: f.says, day: day(x, f.on), src: first && from[0], more: [first?.quote && `“${first.quote}”`, from.length === 1 && from[0].as, f.disputed && 'Other articles say something else'].filter((v): v is string => !!v), from: from.length > 1 ? from : undefined };
    const by: Cell = who ? { t: 'chips', v: [book.add(who)] } : { t: 'text', v: f.who ?? '', soft: 1 }, kind: Cell = sure(f) ?? { t: 'text', v: rated ? '' : KINDS.find(k => k[0] === f.kind)?.[1] ?? '', soft: 1 };
    const view: Cell = self ? { t: 'badge', v: word, mark, tone } : { t: 'fx', v: about ? [[word, mark, tone, [book.add(about)]]] : [] };
    return { id: f.id, href: about && about !== self ? go(s, x.item.get(about)!) : undefined, cells: self ? [says, view, by, kind] : [says, by, kind, view] };
  });
  const text: Col = { name: 'What the article says', w: 560 }, by: Col = { name: 'Who', w: 210, late: true }, kind: Col = { name: rated ? 'Source' : 'Kind', w: 130 };
  return <Rows label="From articles" cols={self ? [text, { name: 'View', w: 150 }, by, kind] : [text, by, kind, { name: 'Speaks to', w: 276, late: true }]} rows={rows} names={book.names} />;
}

const monthName = (m: string) => new Date(`${m}-15T12:00:00Z`).toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });
/** All of them, one page at a time. Only the facts of the open page are sent. */
export async function Articles({ s, q }: { s: Scope; q: Query }) {
  const months = await foundMonths(), self = s.x.item.get(one(q.about) ?? ''), tally = months.flatMap(m => m.brief.tally), speak = self && months.flatMap(m => m.brief.about).filter(f => aboutOf(s, f) === self.key);
  const kind = KINDS.find(k => k[0] === one(q.type))?.[0], when = /^\d{4}-\d{2}(-\d{2})?$/.test(one(q.when) ?? '') ? one(q.when) : undefined, want: Want = { themes: self ? undefined : within(s.x, s.theme), kind, when };
  const count = (w: Want) => (speak ? speak.filter(isFit(w)).length : sum(tally, w)), all = count(want), pages = Math.max(1, Math.ceil(all / PAGE)), page = Math.min(pages, Math.max(1, Math.floor(Number(one(q.page))) || 1));
  const href = (o: { kind?: string; when?: string; page?: number }) => { const p = new URLSearchParams(); if (self) p.set('about', self.key); if (o.kind) p.set('type', o.kind); if (o.when) p.set('when', o.when); if (o.page && o.page > 1) p.set('page', `${o.page}`); return to(`articles${p.size ? `?${p}` : ''}`, s.theme); };
  const list = speak ? speak.filter(isFit(want)).slice((page - 1) * PAGE, page * PAGE) : await pageOf(months, want, page);
  const tabs: Tab[] = [{ id: 'all', label: 'All', n: count({ ...want, kind: undefined }), href: href({ when }), on: !kind }, ...KINDS.map(([id, , label]) => ({ id, label, n: count({ ...want, kind: id }), href: href({ kind: id, when }), on: kind === id }))];
  const parts = choice(tabs);
  // the last days one by one, then whole months
  const had = { ...want, when: undefined }, days = [...new Set((speak ? speak.map(f => f.on) : tally.map(t => t[0])))].sort().reverse().slice(0, 14), spans: [string, string][] = [...days.map((d): [string, string] => [d, day(s.x, d)]), ...months.map((m): [string, string] => [m.month, monthName(m.month)])];
  if (when && !spans.some(o => o[0] === when)) spans.unshift([when, when.length > 7 ? day(s.x, when) : monthName(when)]);
  const whens = [['', 'Any day', href({ kind })], ...spans.filter(([w]) => w === when || count({ ...had, when: w }) > 0).map(([w, name]) => [w, name, href({ kind, when: w })])] as [string, string, string][], where = themeAt(s.x, s.theme)?.name;
  return (
    <Frame title={`${kind === 'view' ? 'Opinions from' : kind === 'forecast' ? 'Forecasts from' : 'From'} articles${where ? ` in ${where}` : ''}`} note="A program reads these out of news articles every night. They never count toward the grade of a belief" right={`Newest first, all ${all.toLocaleString('en-US')}`} only={self && { s, i: self, word: 'From articles about', says: `All ${all}, read by a program. Newest first` }}
      tabs={(parts.length > 0 || whens.length > 1) && <>{parts.length > 0 && <Tabs tabs={parts} label="Which ones" />}{whens.length > 1 && <When value={when ?? ''} options={whens} />}</>}>
      {list.length ? <FoundTable s={s} facts={list} /> : <None text="Nothing from articles here yet." all={{ label: 'All from articles', href: to('articles') }} />}
      {pages > 1 && <nav className="x-pages" aria-label="Pages">{page > 1 ? <Link href={href({ kind, when, page: page - 1 })}>Newer</Link> : <span />}<span>Page {page.toLocaleString('en-US')} of {pages.toLocaleString('en-US')}</span>{page < pages ? <Link href={href({ kind, when, page: page + 1 })}>Older</Link> : <span />}</nav>}
    </Frame>
  );
}

const SHORT = 6;
/** How many facts from articles one theme has, and the newest as a panel for its page. Of all themes together only the number. */
export async function foundIn(s: Scope) {
  const months = await foundMonths(), want: Want = { themes: within(s.x, s.theme) }, n = sum(months.flatMap(m => m.brief.tally), want);
  return { n, panel: n && s.theme ? <Wide id="articles"><Head mark="fact" title="From articles" note="A program reads these out of news articles every night" right={n > SHORT ? `Newest first, all ${n.toLocaleString('en-US')}` : n} href={n > SHORT ? to('articles', s.theme) : undefined} /><FoundTable s={s} facts={(await pageOf(months, want, 1)).slice(0, SHORT)} /></Wide> : null };
}
/** What articles say about one belief, idea or forecast. Beside our own work, never in it. */
export async function InArticles({ s, i }: { s: Scope; i: Item }) {
  if (i.kind !== 'belief' && i.kind !== 'idea' && i.kind !== 'forecast') return null;
  const all = (await foundMonths()).flatMap(m => m.brief.about).filter(f => aboutOf(s, f) === i.key), yes = all.filter(f => f.side === 'same').length;
  if (!all.length) return null;
  return <Bands rows={[<Wide key="articles" id="articles"><Head mark="fact" title="Read in articles" note={`${yes} ${yes === 1 ? 'agrees' : 'agree'}, ${all.length - yes} ${all.length - yes === 1 ? 'conflicts' : 'conflict'}.${i.kind === 'belief' ? ' Not part of the grade' : ''}`} right={all.length > SHORT ? `All ${all.length}` : all.length} href={all.length > SHORT ? to(`articles?about=${i.key}`, s.theme) : undefined} /><FoundTable s={s} facts={all.slice(0, SHORT)} self={i.key} /></Wide>]} />;
}
