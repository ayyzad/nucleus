import type { Metadata } from 'next';
import { Things } from '@/components/desk/bits';
import { Reveal } from '@/components/controls';
import { Cell, Grid, Head, Section, Stack } from '@/components/layout';
import { desk } from '@/lib/desk/page';

export const metadata: Metadata = { title: 'Principles and beliefs' };

export default async function Principles() {
  const m = await desk('/principles'), { picture, principles, beliefs } = m.d.compass;
  return (
    <div className="page">
      <Head title="Principles and beliefs">{picture ?? 'How we look at the world, and what the data makes us think follows from it.'}</Head>
      <Section title="Principles" note="General, and slow to change. They guide where we look, not what we buy."><Grid cols={2} className="even">{principles.map(p => <Cell key={p.id}><h3>{p.says}</h3>{p.how && <p className="muted">{p.how}</p>}</Cell>)}</Grid></Section>
      <Section title="Beliefs" note="Drawn from the data under those principles. Each one says what would prove it wrong."><Grid><Cell flush><ul className="rows beliefs">{beliefs.map(b => <li key={b.id}><Reveal id={b.id} head={<><b>{b.says}</b> <span className="muted small">{b.standing}</span></>}><Stack className="inset">{b.from && <p className="muted small">{b.from}</p>}{b.note && <p>{b.note}</p>}{b.wrong_if && <p><b>Wrong if.</b> {b.wrong_if}</p>}{b.needs.length > 0 && <Things m={m} ids={b.needs} />}</Stack></Reveal></li>)}</ul></Cell></Grid></Section>
    </div>
  );
}
