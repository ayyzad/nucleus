import type { Metadata } from 'next';
import { Lookup } from '@/components/desk/Lookup';
import { Top } from '@/components/explore/Library';
import { Chip } from '@/components/explore/parts';
import { Many, Stack } from '@/components/layout';
import { HeadRow, Row, Table } from '@/components/Table';
import { finder } from '@/lib/desk/model';
import { desk } from '@/lib/desk/page';
import { to } from '@/lib/explore/scope';
import { fmtDate } from '@/lib/format';

export const metadata: Metadata = { title: 'Videos' };
type P = { searchParams: Promise<Record<string, string | string[] | undefined>> };
const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;

export default async function Videos({ searchParams }: P) {
  const m = await desk('/videos'), { d } = m, asked = await searchParams, one = (k: string) => String([asked[k] ?? ''].flat()[0]).slice(0, 200), q = one('q'), topic = one('topic');
  const hit = finder(q), names = new Map(d.methods.map(m => [m.id, m.name])), topics = [...new Set(d.videos.map(v => v.topic))].sort();
  const list = d.videos.filter(v => (!topic || v.topic === topic) && (!q || hit([v.title, v.topic, ...v.methods.map(m => names.get(m))].join(' ')))).sort((a, b) => b.on.localeCompare(a.on));
  return (
    <div className="page">
      <Top m={m} at="videos" title="Videos">{d.videos.length} short videos by someone else that most of the methods here come from. Each opens where its maker put it.</Top>
      <Stack>
        <Lookup q={q} hint="Title or method" pick={{ name: 'topic', label: 'Every topic', value: topic, options: topics.map(t => [t, t]) }} />
        <Table><thead><HeadRow><th>Video</th><th>Methods</th><th>Topic</th><th className="r">Length</th><th>Date</th></HeadRow></thead>
          <tbody>{list.map(v => <Row key={v.id}><td className="subj wide"><a className="head-l" href={v.url} target="_blank" rel="noopener noreferrer">{v.title}</a></td><td className="wide muted">{v.methods.length ? <Many>{v.methods.map(id => <Chip key={id} i={{ icon: 'flask', name: names.get(id)!, href: to(`methods/${id}`) }} />)}</Many> : <span className="none">–</span>}</td><td>{v.topic}</td><td className="r num" data-l="Length">{clock(v.seconds)}</td><td className="num nowrap">{fmtDate(v.on)}</td></Row>)}
            {!list.length && <tr><td colSpan={5}><div className="empty">No video has all of these words. Try fewer.</div></td></tr>}</tbody></Table>
      </Stack>
    </div>
  );
}
