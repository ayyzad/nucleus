/** How it all works: from a piece of news to an idea, every kind of item, how many links each may have, and what is counted and what is judged. */
import Link from 'next/link';
import type { ReactNode } from 'react';
import type { IconName, MarkName } from '@/lib/explore/icons';
import { debate, loop, rules, stories } from '@/lib/explore/guide';
import { clip, LISTS, type Group, type Item, type Kind } from '@/lib/explore/model';
import { go, to, type Scope } from '@/lib/explore/scope';
import { day, lower, nameOf, plural } from './build';
import { Kinds, total } from './Home';
import { GRADES, Hero } from './Item';
import { Bands, Wide } from './Page';
import { Chip, cx, Fill, Fx, Head, Ico, Leg, Panel, Row, Tie, type Name } from './parts';

const big = (n: number) => n.toLocaleString('en-US');
/** A table that has nothing to open. A cell may hold anything. */
function Still({ cols, rows, label }: { cols: { name: string; w: number; right?: boolean }[]; rows: (ReactNode[] | { key: string; wide: ReactNode })[]; label: string }) {
  return (
    <div className="x-table" role="table" aria-label={label} style={{ '--cols': cols.map(c => `minmax(0, ${c.w}fr)`).join(' ') } as React.CSSProperties}>
      <div className="x-cols" role="row">{cols.map(c => <span key={c.name} role="columnheader" className={cx(c.right && 'r')}>{c.name}</span>)}</div>
      {rows.map((r, n) => (Array.isArray(r) ? <div key={n} role="row" className="x-tr still">{r.map((c, k) => <div key={k} role="cell" className={cx('x-td', cols[k].right && 'r c-num')} data-l={cols[k].name}>{c}</div>)}</div> : <div key={r.key} role="row" className="x-aside"><div role="cell">{r.wide}</div></div>))}
    </div>
  );
}
const Kindly = ({ icon, name, href }: { icon: IconName | MarkName; name: string; href?: string }) => <span className="x-kindly"><Ico n={icon} />{href ? <Link href={href} prefetch={false}>{name}</Link> : <b>{name}</b>}</span>;
/** Words and what they mean, side by side. */
const Keys = ({ w, rows }: { w: number; rows: [ReactNode, ReactNode, ReactNode?][] }) => <dl className="x-keys" style={{ '--k': `${w}px` } as React.CSSProperties}>{rows.map(([k, v, n], i) => <div key={i}><dt>{k}</dt><dd>{v}</dd>{n !== undefined && <dd className="n">{n}</dd>}</div>)}</dl>;
/** One step of a story: what sort of thing it is, its name, and a few words about it. */
const Step = ({ icon, word, next, name, href, children, foot }: { icon: IconName | MarkName; word: string; next?: boolean; name: string; href?: string; children: ReactNode; foot?: ReactNode }) => (
  <div className="x-step"><span><Ico n={icon} />{word}{next && <Ico n="right" className="to" />}</span>{href ? <Link href={href} prefetch={false}>{name}</Link> : <b>{name}</b>}<p>{children}</p>{foot}</div>
);
const Out = ({ href, children }: { href: string; children: ReactNode }) => <a className="x-src" href={href} target="_blank" rel="noopener noreferrer">{children}<Ico n="out" /></a>;

const LABELS: [[string, MarkName, Group][], string][] = [
  [[['Bullish', 'bull', 'bull']], 'Good for the company named beside it'], [[['Bearish', 'bear', 'bear']], 'Bad for the company named beside it'],
  [[['Supports', 'supports', 'supports'], ['Contradicts', 'contradicts', 'contradicts']], 'What a fact does to a belief or a forecast'], [[['Agrees', 'supports', 'agree'], ['Disagrees', 'contradicts', 'disagree']], 'What a person, a forecast, an idea or another belief says about a belief'],
  [[['Demand up', 'up', 'bull'], ['Demand down', 'down', 'bear']], 'More or fewer buyers'], [[['Price up', 'up', 'bull'], ['Price down', 'down', 'bear']], 'Good or bad for whoever sells it. Amber if all pay it, like interest'],
  [[['Progress', 'progress', 'bull'], ['Risk down', 'down', 'bull']], 'It works better, or less can go wrong'], [[['Shortage', 'shortage', 'more'], ['Supply down', 'down', 'more']], 'Too little of it: good for some, bad for others'],
  [[['Supply risk', 'risk', 'more'], ['Risk up', 'risk', 'more']], 'More can go wrong: an opening or a problem'], [[['Supply up', 'up', 'less']], 'More of it to go around'],
];
const QUESTIONS = [
  ['Does it feel inevitable?', 'Then only who and when are open'], ['Is the new thing better for the buyer?', 'Cheaper to buy or run, or nicer to use'], ['What does the market believe?', 'And which fact shows it is wrong'], ['Who is seriously trying?', 'One company, or many'],
  ['Is the leader truly unusual?', 'Judged the way an early investor would'], ['Has a demanding customer chosen it?', 'One that checks everything before it buys'], ['Does being right pay enough?', 'Many times what being wrong costs'],
];

export function Guide({ s, read = 0 }: { s: Scope; /** How many facts came out of articles. */ read?: number }) {
  const { x } = s, all = { ...s, theme: undefined }, told = stories(x), first = told[0], second = told[1] ?? first, talk = debate(x), circle = loop(x), r = rules(x), fields = new Set(x.d.facts.filter(f => f.kind === 'event' && f.field).map(f => f.field)), wide = fields.has('Physics') && fields.has('Politics and law');
  const chip = (i?: Item, name?: string) => (i ? <Chip i={{ ...nameOf(all, i), ...(name && { name }) }} /> : <span className="x-none">–</span>), warnings = [...x.m.idea.values()].flatMap(i => i.breaks), pressed = (t: { topic: Item; need: { way: string } }) => `${t.topic.name}: ${t.need.way === 'eased' ? 'less' : t.need.way === 'mixed' ? 'both ways' : 'more'}${t.need.way === 'mixed' ? '' : ' pressure'}`;
  const list = (k: Kind) => LISTS.find(l => l.kind === k)!, kind = (k: Kind, name: string, example: ReactNode, from: string): ReactNode[] => { const l = list(k); return [<Kindly key="n" icon={l.icon} name={name} href={to(l.path)} />, l.what, example, <span key="f" className="x-soft">{from}</span>, <span key="c" className="x-num">{big(k === 'theme' ? x.themes.length : x.all[k].length)}</span>]; };
  const more = (icon: IconName | MarkName, name: string, what: string, example: ReactNode, from: string, n: number): ReactNode[] => [<Kindly key="n" icon={icon} name={name} />, what, example, <span key="f" className="x-soft">{from}</span>, <span key="c" className="x-num">{big(n)}</span>];
  const kinds: Parameters<typeof Still>[0]['rows'] = [
    kind('fact', 'News and facts', chip(second?.news ?? x.all.fact[0]), 'News, filings, public data'), more('cause', 'Cause', 'The reason behind several pieces of news', chip(second?.cause ?? x.all.cause[0]), 'Judged by Claude', x.all.cause.length),
    ...(read ? [[<Kindly key="n" icon="fact" name="From articles" href={to('articles')} />, 'One fact a program read in an article, with the words it comes from. Official: from the filing, agency or company itself. Confirmed: two sites found it out on their own. One source: reported once. Opinions and forecasts are marked as such. None of it counts toward a grade', <span key="x" className="x-none">–</span>, <span key="f" className="x-soft">News articles, every night</span>, <span key="c" className="x-num">{big(read)}</span>]] : []),
    kind('topic', 'Topic', chip(second?.topic ?? x.all.topic[0]), 'Chosen by Claude'), kind('theme', 'Theme', chip(second?.theme ?? x.all.theme[0]), 'A fixed list'), kind('signal', 'Signal', second ? <Chip i={{ icon: 'signal', name: pressed(second), href: go(all, second.topic) }} /> : chip(x.all.signal[0]), 'Counted by fixed rules'),
    more('lead', 'Lead', 'Companies a signal points to. Worth a look, not an idea yet', chip(second?.lead ?? x.all.lead[0]), 'Judged by Claude', x.all.lead.length), kind('idea', 'Idea', chip(second?.idea ?? x.all.idea[0]), 'Judged by Claude'),
    more('warning', 'Warning sign', 'What would prove an idea wrong, and by when', second?.it.breaks[0] ? <Chip i={{ icon: 'warning' as Name['icon'], name: clip(second.it.breaks[0].what, 44), href: go(all, second.idea, 'page') }} /> : <span className="x-none">–</span>, 'Judged by Claude', warnings.length),
    kind('belief', 'Belief', chip(talk?.i ?? x.all.belief[0]), 'Mostly from the news'), more('quote', 'Quote', 'One person’s exact words, agreeing or disagreeing with a belief', chip(talk?.yes?.quote ?? x.all.quote[0]), 'News and interviews', x.all.quote.length), kind('person', 'Person', chip(talk?.yes?.who ?? x.all.person[0]), 'News and public records'),
    ...(talk?.yes && talk.no ? [{ key: 'talk', wide: <><div><h3><Ico n="belief" />One belief, many quotes</h3><p>{plural(talk.agree.length + talk.disagree.length, 'person', 'people')} have said something about this belief. {talk.agree.length} agree and {talk.disagree.length} disagree. That never changes its grade, which comes from our data only.</p></div>{([['agrees with', talk.yes], ['disagrees with', talk.no]] as const).map(([say, v]) => <div key={say}><span>Said by {v.who.name}</span><Chip i={nameOf(all, v.quote)} /><span className="x-legs"><Leg say={say} i={nameOf(all, talk.i)} /></span></div>)}</> }] : []),
    kind('company', 'Company', chip(second?.company ?? x.all.company[0]), 'News, company filings'), kind('gov', 'Government', chip(x.all.gov[0]), 'News and public records'), kind('place', 'Place', chip(x.all.place[0]), 'News and public records'), kind('date', 'Date', chip(x.all.date[0]), 'Announced, or a guess'), kind('forecast', 'Forecast', chip(x.all.forecast[0]), 'The person who made it'),
  ];
  const link = (icon: IconName | MarkName, name: string, say: string, end: [IconName | MarkName, string], many: string, now: string): ReactNode[] => [<Kindly key="n" icon={icon} name={name} />, <Tie key="t" say={say} i={{ icon: end[0] as IconName, name: end[1] }} />, many, <span key="d" className="x-soft">{now}</span>];
  const links: Parameters<typeof Still>[0]['rows'] = [
    link('idea', 'Idea', 'is a bet on', ['company', 'Company'], 'At most 1', r.bet), link('idea', 'Idea', 'is based on', ['belief', 'Belief or signal'], 'At least 1', r.based), link('warning', 'Warning sign', 'would prove wrong', ['idea', 'Idea'], 'Exactly 1', r.warns), link('news', 'News', 'affects', ['topic', 'Topic'], 'Any number', r.affects),
    { key: 'cause', wide: <><div><h3><Ico n="news" />News has at most 1 cause</h3><p>News with the same cause counts once. Ten reports about one war are one reason, not ten. Today {r.caused.n} of {r.caused.of} pieces of news have a cause.</p></div>{first?.cause && <><div><span>Example</span>{chip(first.news)}</div><div><span>Its cause</span>{chip(first.cause)}</div></>}</> },
    link('signal', 'Signal', 'is about', ['topic', 'Topic'], 'Exactly 1', 'Each topic has at most 1 signal'), link('signal', 'Signal', 'gathers', ['news', 'News'], 'At least 1', r.gathers), link('lead', 'Lead', 'comes from', ['signal', 'Signal'], 'Exactly 1', r.from), link('lead', 'Lead', 'points to', ['company', 'Company'], 'Any number', r.points),
    link('fact', 'Fact', 'mentions', ['company', 'Company, topic or place'], 'Any number', r.mentions), link('fact', 'Fact', 'is bullish or bearish for', ['idea', 'Idea'], 'Any number', r.bull), link('topic', 'Topic', 'belongs to', ['theme', 'Theme'], 'At least 1', r.belongs), link('forecast', 'Forecast', 'was made by', ['person', 'Person or company'], 'Exactly 1', r.made),
    link('quote', 'Quote', 'was said by', ['person', 'Person'], 'Exactly 1', r.said), link('quote', 'Quote', 'agrees or disagrees with', ['belief', 'Belief'], 'At most 1', r.sides), link('belief', 'Belief', 'shared or disputed in', ['quote', 'Quote'], 'Any number', r.shared), link('company', 'Company', 'is led by', ['person', 'Person'], 'At most 1', 'One chief executive at a time'),
  ];
  const grades = x.d.grades, main = grades.filter(g => !g.id.startsWith('d-') && !g.opinion).length, graded = (g?: string) => grades.filter(o => o.grade === g).length;
  return (
    <div className="x-grid" data-kind="guide">
      <Hero icon="help" word="Guide" title="How This All Works" about="How news turns into ideas, what can be linked to what, and which parts are counted and which are judged" sum={`${big(total(all))} items`} boxes={[{ icon: 'date', label: 'New research', value: 'Added every day' }, { icon: 'news', label: 'News', value: `From ${plural(fields.size, 'field')}${wide ? ', physics to politics' : ''}` }]}><Kinds s={all} /></Hero>
      <Bands rows={[
        first && <Wide><Head mark="news" title="From a piece of news to an idea" right="A real example" /><div className="x-steps-of">
          <Step icon="news" word="News" next name={first.news.name} href={go(all, first.news)}>One thing that happened, with its source</Step>
          <Step icon="topic" word="Topic" next name={first.topic.name} href={go(all, first.topic)}>One specific thing we follow, because business depends on it</Step>
          <Step icon="signal" word="Signal" next name={pressed(first)} href={go(all, first.topic)}>What all the news on it adds up to. Here: {plural(first.need.fields.length, 'field')}, {plural(first.need.causes.length, 'cause')}</Step>
          <Step icon="lead" word="Lead" next name={first.lead.name} href={go(all, first.lead)}>A company the signal points to. Worth a look</Step>
          <Step icon="company" word="Company" next name={first.company.name} href={go(all, first.company)}>{first.company.about ?? 'A business, on the stock market or private'}</Step>
          <Step icon="idea" word="Idea" name={first.idea.name} href={go(all, first.idea)}>One stock, with bullish and bearish facts</Step>
        </div></Wide>,
        <Wide><Head mark="link" tone="link" title="Every kind of item" note={second ? `The first eight examples are one real story, from the news to ${second.company.name}` : undefined} right={kinds.filter(Array.isArray).length} /><Still label="Every kind of item" cols={[{ name: 'Name', w: 162 }, { name: 'What it is', w: 456 }, { name: 'For example', w: 266 }, { name: 'Where it comes from', w: 212 }, { name: 'Items', w: 80, right: true }]} rows={kinds} /></Wide>,
        <Wide><Head mark="link" tone="link" title="How many links are allowed" right={links.length} /><Still label="How many links are allowed" cols={[{ name: 'Item', w: 210 }, { name: 'Link', w: 440 }, { name: 'How many', w: 160 }, { name: 'In the data today', w: 366 }]} rows={links} /></Wide>,
        <Row cols={[1, 1]}>
          <Panel><Head mark="link" tone="link" title="What the labels mean" note="Green points to a place to invest, red away from it, amber can be either" /><Keys w={236} rows={[...LABELS.map(([ls, what]): [ReactNode, ReactNode] => [<span key="l" className="x-one">{ls.map(([word, mark, tone]) => <Fx key={word} tone={tone} mark={mark} word={word} />)}</span>, what]), [<span key="d" className="x-day"><Ico n="check" />{day(x, x.m.asOf)}</span>, 'The day we checked a fact']]} /></Panel>
          <Panel><Head mark="belief" title="How a belief gets its grade" note="From our data only. What people say never changes it" />
            <Keys w={122} rows={[['Causes', 'At least 3 separate causes push the same way'], ['Fields', 'News from at least 3 fields shows the same thing'], ['Holds up', 'Still stands without any one cause or field'], ['Grows', '1.5 times its share of the news in 2020 to 2022'], ['Numbers', 'A public price or figure is well above its last 10 years']]} />
            <p className="x-between">Grades today.{main > 0 && ` The ${main} main beliefs are checked against public numbers instead`}</p>
            <Keys w={122} rows={[[GRADES.strong, 'Passes all 5', graded('strong')], [GRADES.building, 'Passes 3 or 4', graded('building')], [GRADES.thin, 'Passes 2 or fewer', graded('thin')], ['No grade yet', 'Not checked yet', graded()]]} /></Panel>
        </Row>,
        <Row cols={[1, 1]}>
          <Panel><Head mark="calculator" title="Counted by fixed rules" /><Keys w={182} rows={[['Signals', 'How many fields and causes agree on a topic'], ['Grades of beliefs', 'The five checks above'], ['Themes of items', 'Passed on from the topics an item is linked to'], ['Number of links', 'Added up for every item'], ['What a price assumes', 'The profit growth behind the price of today'], ['Quotes', 'Matched word for word with the source'], ['Who said it first', 'The earliest quote we found for each belief']]} /></Panel>
          <Panel><Head mark="pen" title="Judged by Claude" /><Keys w={182} rows={[['Effects', 'Which topic the news affects, and how'], ['Bullish or bearish', 'What a fact means for a stock'], ['Leads', 'Which companies a signal points to'], ['Ideas', 'The answers to the questions we ask of every idea'], ['Themes of topics', 'Where every topic belongs'], ['Forecasts', 'How well each one is holding up so far'], ['Agree or disagree', 'What a quote says about a belief']]} /></Panel>
        </Row>,
        <Wide><Head mark="warning" title="The questions we ask of every idea" note="Every idea has its own page with the answers. “No” and “not worked out yet” are fine answers" right={QUESTIONS.length} /><div className="x-asks">{QUESTIONS.map(([q, why]) => <div key={q}><b>{q}</b><span>{why}</span></div>)}<Fill /></div></Wide>,
        <Wide><Head mark="idea" title="What inspired this approach" right="Palantir, ontologies and graph databases" />
          <Row cols={[352, 432, 392]}>
            <Step icon="warning" word="The problem" name="Useful facts sit in separate places">News, company filings and government records do not point to each other. What matters often only shows once they are put together.</Step>
            <Step icon="company" word="Palantir" name="Real things, and the links between them" foot={<Out href="https://www.palantir.com/docs/foundry/ontology/overview">palantir.com</Out>}>Palantir makes software that joins separate data. It describes an organization as real things, such as plants, products and orders, and the links between them. It calls that an ontology.</Step>
            <Step icon="lead" word="Graph databases" name="Links are data too" foot={<Out href="https://neo4j.com/docs/getting-started/graph-database/">neo4j.com</Out>}>A graph database keeps things as points and stores the links between them, instead of rows in tables. That makes it easy to go from one thing to the next.</Step>
          </Row>
          {circle && <Row cols={[352, 432, 392]} className="under">
            <div className="x-step"><span><Ico n="news" />Separate sources<Ico n="right" className="to" /></span><ul>{circle.say.map((say, n) => <li key={n}><Out href={circle.from[n].url}>{circle.from[n].host}</Out>{circle.at[n].name} {say} {circle.at[(n + 1) % 4].name}</li>)}</ul></div>
            <div className="x-step"><span><Ico n="topic" />One linked map<Ico n="right" className="to" /></span><Circle s={all} at={circle.at} say={circle.say} /></div>
            <div className="x-step"><span><Ico n="idea" />What it shows</span><b>{circle.at[0].name} and {circle.at[2].name} are linked twice, through {circle.at[1].name} and through {circle.at[3].name}</b><p>Each source holds one piece. Together they show it.</p><ul><li><span>What we took from both</span>One item for each company, place, person or topic, however many sources name it</li><li>Every link says what it means</li><li>Any link can be followed to the next item</li></ul></div>
          </Row>}
          <p className="x-last">Inspiration only: we have no ties to Palantir or Neo4j. Our own research is kept as linked text files and built into a database. A link shows a connection. It does not predict a price.</p>
        </Wide>,
      ]} />
    </div>
  );
}
/** Four items in a square, each linked to the next. Read from the top left, clockwise. */
function Circle({ s, at, say }: { s: Scope; at: Item[]; say: string[] }) {
  const back = (n: number) => { const l = s.x.links.get(at[(n + 1) % 4].key)?.find(o => o.to === at[n].key && o.back === say[n]); return l?.say ?? say[n]; };
  // the lower side and the left side run against the reading direction, so they say it from the other end
  return <div className="x-circle"><Chip i={nameOf(s, at[0])} /><span>{lower(say[0])}</span><Chip i={nameOf(s, at[1])} /><span className="v">{back(3)}</span><i /><span className="v">{say[1]}</span><Chip i={nameOf(s, at[3])} /><span>{back(2)}</span><Chip i={nameOf(s, at[2])} /></div>;
}
