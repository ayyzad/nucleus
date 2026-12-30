import type { Metadata } from 'next';
import Link from 'next/link';
import { Fragment } from 'react';
import { notFound } from 'next/navigation';
import { Cell, Grid, Head } from '@/components/layout';
import { desk } from '@/lib/desk/page';
import { fmtDate } from '@/lib/format';
import { DESK } from '@/lib/nav';

type P = { params: Promise<{ id: string }> };
export async function generateMetadata({ params }: P): Promise<Metadata> { const { id } = await params; return { title: (await desk(`/videos/${id}`)).d.videos.find(s => s.id === id)?.title }; }
const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

export default async function One({ params }: P) {
  const { id } = await params, { d } = await desk(`/videos/${id}`), v = d.videos.find(s => s.id === id);
  if (!v) notFound();
  const methods = d.methods.filter(m => v.methods.includes(m.id));
  return (
    <div className="page">
      <Head title={v.title} crumb={<><Link href={`${DESK}/videos`}>Videos</Link><span>{v.topic}</span><span className="num">{fmtDate(v.on)}</span></>} side={<a className="btn" href={v.url} target="_blank" rel="noopener noreferrer">Watch it</a>} />
      <Grid cols="2-1">
        <Cell title="What is said"><dl className="talk">{v.said.map(([at, text], i) => <Fragment key={i}><dt>{clock(at)}</dt><dd>{text}</dd></Fragment>)}</dl></Cell>
        <Cell title="Methods">{methods.length ? <ul className="plain">{methods.map(m => <li key={m.id}><Link className="link" href={`${DESK}/methods/${m.id}`}>{m.name}</Link></li>)}</ul> : <p className="muted">None on file.</p>}
          {v.views !== undefined && <p className="small muted">{v.views.toLocaleString('en-US')} views{v.saves !== undefined && `, ${v.saves.toLocaleString('en-US')} saves`}</p>}</Cell>
      </Grid>
      {v.caption && <Grid><Cell title="What the maker wrote under it"><p className="muted">{v.caption}</p></Cell></Grid>}
      {(v.code || v.output) && <Grid cols={2} className="even">{v.code && <Cell title="Code on screen"><pre className="code">{v.code}</pre></Cell>}{v.output && <Cell title="What it printed"><pre className="code">{v.output}</pre></Cell>}</Grid>}
    </div>
  );
}
