import Link from 'next/link';
import { ent } from '@/lib/ent';
import { fmtDate } from '@/lib/format';
import type { Model } from '@/lib/model';
import type { Analysis } from '@/lib/updates/types';
import { Markdown } from './Markdown';
import { Ent } from './ui';
import { Reveal } from './controls';
import { Grid } from './layout';

export const SavedAnswers = ({ m, list }: { m: Model; list: Analysis[] }) => (
  <Grid>{list.map(a => (
    <Reveal className="cell saved" key={a.id} id={a.id} head={<><span className="num muted small">{fmtDate(a.at.slice(0, 10))}</span><b>{a.question}</b></>}>
      <Markdown text={a.answer} />
      <div className="tags ents">{a.about.filter(id => m.nodeById.has(id)).slice(0, 14).map(id => <Ent key={id} {...ent(m, id)} />)}</div>
      {a.change && <p className="small"><Link className="link" href={`/${m.ind.slug}/updates#${a.change}`}>What it changed in the data</Link></p>}
    </Reveal>))}</Grid>
);
