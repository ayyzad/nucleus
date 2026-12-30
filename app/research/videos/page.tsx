import type { Metadata } from 'next';
import Link from 'next/link';
import { Lookup } from '@/components/desk/Lookup';
import { Head, Stack } from '@/components/layout';
import { HeadRow, Row, Table } from '@/components/Table';
import { finder } from '@/lib/desk/model';
import { desk } from '@/lib/desk/page';
import { fmtDate } from '@/lib/format';
import { DESK } from '@/lib/nav';

export const metadata: Metadata = { title: 'Videos' };
type P = { searchParams: Promise<Record<string, string | string[] | undefined>> };
const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;

export default async function Videos({ searchParams }: P) {
  const { d } = await desk('/videos'), asked = await searchParams, one = (k: string) => String([asked[k] ?? ''].flat()[0]).slice(0, 200), q = one('q'), topic = one('topic');
  const hit = finder(q), names = new Map(d.methods.map(m => [m.id, m.name])), topics = [...new Set(d.videos.map(v => v.topic))].sort();
  const list = d.videos.filter(v => (!topic || v.topic === topic) && (!q || hit([v.title, v.topic, v.caption, v.code, ...v.methods.map(m => names.get(m)), ...v.said.map(s => s[1])].join(' ')))).sort((a, b) => b.on.localeCompare(a.on));
  // where in the video it is said, when one passage holds every word
  const place = (v: typeof d.videos[number]) => (q ? v.said.find(s => hit(s[1])) : undefined);
  return (
    <div className="page">
      <Head title="Videos">{d.videos.length} short videos with their full text. The words are the maker’s own and are kept here for private study only.</Head>
      <Stack>
        <Lookup q={q} hint="Any word said in a video" pick={{ name: 'topic', label: 'Every topic', value: topic, options: topics.map(t => [t, t]) }} />
        <Table><thead><HeadRow><th>Video</th><th>{q ? 'Where it is said' : 'Methods'}</th><th>Topic</th><th className="r">Length</th><th>Date</th></HeadRow></thead>
          <tbody>{list.map(v => { const at = place(v); return <Row key={v.id}><td className="subj wide"><Link className="head-l" prefetch={false} href={`${DESK}/videos/${v.id}`}>{v.title}</Link></td><td className="wide muted">{at ? <><span className="num">{clock(at[0])}</span> {at[1]}</> : v.methods.map(m => names.get(m)).join(', ') || <span className="none">–</span>}</td><td>{v.topic}</td><td className="r num" data-l="Length">{clock(v.seconds)}</td><td className="num nowrap">{fmtDate(v.on)}</td></Row>; })}
            {!list.length && <tr><td colSpan={6}><div className="empty">No video has all of these words. Try fewer.</div></td></tr>}</tbody></Table>
      </Stack>
    </div>
  );
}
