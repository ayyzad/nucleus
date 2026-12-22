import Link from 'next/link';
import { ent } from '@/lib/ent';
import { fmtDate } from '@/lib/format';
import type { Model } from '@/lib/model';
import type { Analysis } from '@/lib/updates/types';
import { Markdown } from './Markdown';
import { Ent } from './ui';

export const SavedAnswers = ({ m, list }: { m: Model; list: Analysis[] }) => (
  <div className="cells">{list.map(a => (
    <details className="cell saved" key={a.id} id={a.id}>
      <summary><span className="num muted small">{fmtDate(a.at.slice(0, 10))}</span><b>{a.question}</b></summary>
      <Markdown text={a.answer} />
      <div className="tags ents" style={{ marginTop: 14 }}>{a.about.filter(id => m.nodeById.has(id)).slice(0, 14).map(id => <Ent key={id} {...ent(m, id)} />)}</div>
      {a.change && <p className="small" style={{ marginTop: 10 }}><Link className="link" href={`/${m.ind.slug}/updates#${a.change}`}>What it changed in the data</Link></p>}
    </details>))}</div>
);
