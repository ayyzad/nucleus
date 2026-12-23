import type { Metadata } from 'next';
import { AskView } from '@/components/AskView';
import { SavedAnswers } from '@/components/Saved';
import { relHuman } from '@/lib/format';
import { ownerOnly } from '@/lib/owner';
import { load, type PageProps } from '@/lib/page';
import { Head, Section } from '@/components/layout';

export const metadata: Metadata = { title: 'Ask', robots: { index: false } };
export const dynamic = 'force-dynamic';

export default async function Ask({ params }: PageProps) {
  await ownerOnly(`/${(await params).industry}/admin/ask`);
  const { m, ind } = await load(params);
  // enough to show ids as names, for proposals that point at things already in the data
  const names = Object.fromEntries([...m.E.map(e => [e.id, e.name]), ...m.R.map(r => [r.id, `${m.get(r.from_id).name} ${relHuman(r.type)} ${m.get(r.to_id).name}`]), ...m.kb.open_gaps.map(g => [g.id, g.topic])]);
  const examples = [...(ind.picks.askExamples ?? []), ...m.kb.open_gaps.filter(g => g.priority === 'high').map(g => g.research_question)].slice(0, 6);
  return (
    <div className="page">
      <Head title="Ask">Put a question to an analyst that knows this data and can search the web. What it finds can go straight into the data, with sources, once you approve it.</Head>
      <AskView names={names} examples={examples} />
      {ind.log.analyses.length > 0 && <Section title={`Saved answers (${ind.log.analyses.length})`}><SavedAnswers m={m} list={ind.log.analyses} /></Section>}
    </div>
  );
}
