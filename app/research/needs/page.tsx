import type { Metadata } from 'next';
import Link from 'next/link';
import { Cites, Push, Verdict, Way } from '@/components/desk/bits';
import { Head, Many, Stack } from '@/components/layout';
import { HeadRow, Row, Table } from '@/components/Table';
import { Ent } from '@/components/ui';
import { entOf } from '@/lib/desk/model';
import { desk } from '@/lib/desk/page';
import { fmtDate } from '@/lib/format';
import { DESK } from '@/lib/nav';

export const metadata: Metadata = { title: 'Topics' };

export default async function Needs() {
  const m = await desk('/needs'), needs = [...m.d.needs].sort((a, b) => b.score - a.score), most = Math.max(1, ...needs.map(n => Math.abs(n.score)));
  return (
    <div className="page">
      <Head title="Topics">What the news is doing to each topic we follow. When demand rises or supply shrinks, its bar goes to the right. When it gets easier to come by, its bar goes to the left. The score counts separate events and causes. {m.d.about.needs ?? 'It is not a price forecast.'}</Head>
      <Table><thead><HeadRow><th>Topic</th><th>Now</th><th>Push</th><th className="r">Events</th><th>Causes</th><th>Fields it was seen in</th><th>Ideas</th></HeadRow></thead>
        <tbody>{needs.map(n => {
          const events = n.events.map(e => ({ ...e, f: m.fact.get(e.fact)! })).sort((a, b) => b.f.on.localeCompare(a.f.on)), ideas = m.ideas.get(n.thing) ?? [];
          return (
            <Row key={n.thing} wide={8} detail={<Stack>{n.note && <p>{n.note}</p>}<ul className="rows">{events.map(e => <li className="ev" key={e.fact}><span className="d num">{fmtDate(e.f.on)}</span><div><p className="up">{e.f.text}</p><p><span className={`badge b-${e.way === 'presses' ? 'warn' : 'pos'}`}>{e.way === 'presses' ? 'Tighter' : 'Relief'}</span> {e.how && `${e.how} `}<Cites src={e.f.src} /></p></div></li>)}</ul></Stack>}>
              <td className="subj"><Ent {...entOf(m, n.thing)} mark={false} /></td><td><Way v={n.way} /></td><td data-l="Push"><Push score={n.score} most={most} /></td><td className="r num" data-l="Events">{n.events.length}</td>
              <td className="wide muted">{n.causes.join(', ') || <span className="none">–</span>}</td><td className="muted">{n.fields.length ? <Many>{n.fields.map(f => <span key={f}>{f}</span>)}</Many> : <span className="none">–</span>}</td>
              <td>{ideas.length ? <Many>{ideas.map(i => <Link key={i.id} href={`${DESK}/ideas/${i.id}`}><Verdict v={i.verdict} /></Link>)}</Many> : <span className="none">–</span>}</td>
            </Row>);
        })}</tbody></Table>
    </div>
  );
}
