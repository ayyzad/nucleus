import type { Metadata } from 'next';
import { ThingsTable } from '@/components/desk/tables';
import { Head } from '@/components/layout';
import { entOf, TYPE_LABEL } from '@/lib/desk/model';
import { desk } from '@/lib/desk/page';

export const metadata: Metadata = { title: 'Companies and topics' };
export default async function Entities() {
  const m = await desk('/entities');
  return (
    <div className="page">
      <Head title="Companies and topics">Every name in the research, with what we know about it. “Growth in the price” is the yearly profit growth the price already assumes, by our own rough sum.</Head>
      <ThingsTable start="company" rows={m.d.world.things.map(t => {
        const o = m.outlook.get(t.id), idea = t.type === 'company' ? m.ideas.get(t.id)?.[0] : undefined;
        return { ...entOf(m, t.id), type: t.type, group: TYPE_LABEL[t.type], about: t.about ?? null, links: m.ties.get(t.id)?.length ?? 0, facts: m.facts.get(t.id)?.length ?? 0, idea: idea ? { id: idea.id, verdict: idea.verdict } : null, growth: o?.sales ?? null, assumed: o?.needs_low ?? o?.needs_high ?? null };
      })} />
    </div>
  );
}
