import type { Metadata } from 'next';
import { Lookup } from '@/components/desk/Lookup';
import { TimeChart } from '@/components/desk/TimeChart';
import { Top } from '@/components/explore/Library';
import { Cell, Grid } from '@/components/layout';
import { finder } from '@/lib/desk/model';
import { desk } from '@/lib/desk/page';
import { fmtDate } from '@/lib/format';

export const metadata: Metadata = { title: 'Headlines' };
type P = { searchParams: Promise<Record<string, string | string[] | undefined>> };
const MOST = 60;

export default async function News({ searchParams }: P) {
  const m = await desk('/news'), news = m.d.news, asked = await searchParams, one = (k: string) => String([asked[k] ?? ''].flat()[0]).slice(0, 200), q = one('q'), days = [...news.days].sort((a, b) => b.on.localeCompare(a.on));
  const on = days.some(x => x.on === one('on')) ? one('on') : '', hit = finder(q), from = days.filter(x => !on || x.on === on);
  const stories = from.flatMap(x => x.top.map(s => ({ ...s, on: x.on }))).filter(s => !q || hit(`${s.title} ${s.site}`)), shown = q || on ? stories : days[0]?.top.map(s => ({ ...s, on: days[0].on })) ?? [];
  const papers = news.papers.filter(p => (!on || p.on === on) && (!q || hit(p.title))).sort((a, b) => b.on.localeCompare(a.on));
  return (
    <div className="page">
      <Top m={m} at="news" title="Headlines">Headlines on {news.topic.toLowerCase()}, collected every day from the world’s English-language sites. For each day we keep the {Math.max(0, ...days.map(x => x.top.length))} stories that most sites carried.</Top>
      {days.length > 1 && <Grid><Cell title={`Headlines on ${news.topic.toLowerCase()}, per day`} note="Different headlines. One story often runs under many."><TimeChart height={180} chart={{ id: 'about', group: '', title: `Headlines on ${news.topic.toLowerCase()}`, unit: 'count', every: 'day', series: [{ name: 'Headlines', points: [...days].reverse().map(x => [x.on, x.about]) }], src: [] }} /></Cell></Grid>}
      <Lookup q={q} hint="Search the kept headlines" pick={{ name: 'on', label: q ? 'Every day' : 'Latest day', value: on, options: days.map(x => [x.on, fmtDate(x.on)]) }} />
      <Grid cols="2-1">
        <Cell flush title={q ? `${stories.length} ${stories.length === 1 ? 'story' : 'stories'} found` : fmtDate(on || days[0]?.on)} note={stories.length > MOST && q ? `The latest ${MOST} are shown.` : undefined}>
          {shown.length ? <ul className="rows">{shown.slice(0, MOST).map((s, i) => <li className="ev" key={i}><span className="d num">{fmtDate(s.on)}</span><div><a className="link" href={s.url} target="_blank" rel="noopener noreferrer">{s.title}</a><p>{s.site}{s.sites && s.sites > 1 ? `, on ${s.sites} sites` : ''}</p></div></li>)}</ul> : <p className="empty">No kept headline has all of these words.</p>}
        </Cell>
        <Cell flush title="In the business papers" note={`Headlines on ${news.topic.toLowerCase()} from the papers we read apart.`}>
          {papers.length ? <ul className="rows">{papers.slice(0, MOST).map(p => <li className="ev" key={p.url}><span className="d num">{fmtDate(p.on)}</span><div><a className="link" href={p.url} target="_blank" rel="noopener noreferrer">{p.title}</a><p>{p.paper}</p></div></li>)}</ul> : <p className="empty">None for this choice.</p>}
        </Cell>
      </Grid>
    </div>
  );
}
