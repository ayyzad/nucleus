import type { Metadata } from 'next';
import { Load } from '@/components/desk/Load';
import { Head, Section } from '@/components/layout';
import { Latest } from '@/components/Latest';
import { SignOut } from '@/components/SignIn';
import { HeadRow, Row, Table } from '@/components/Table';
import { heldDesk } from '@/lib/desk/page';
import { getDesk } from '@/lib/desk/store';
import { fmtDate } from '@/lib/format';
import { DESK } from '@/lib/nav';
import { ownerOnly } from '@/lib/owner';
import { readNeedsPassword } from '@/lib/updates/auth';

export const metadata: Metadata = { title: 'Load research', robots: { index: false } };
export const dynamic = 'force-dynamic';

export default async function Admin() {
  await ownerOnly(`${DESK}/admin`);
  const h = await heldDesk(), past = await getDesk().past();
  return (
    <div className="page">
      <Head title={h && !h.sample ? 'Load research' : 'No research loaded yet'} side={<><Latest /><SignOut /></>}>The research lives in the database, never in the code. {readNeedsPassword() ? 'The site asks for the password, so only you can read it.' : 'Everyone can read it, so keep private things out of the file. Links to pages on claude.ai show only for you.'}</Head>
      <Load undo={past[0] ? fmtDate(past[0].at.toISOString().slice(0, 10)) : null} />
      <Section title="Past loads" note="Each load keeps the version before it, so the last one can be taken back.">
        <Table><thead><HeadRow><th>When</th><th>How</th><th>What changed</th></HeadRow></thead><tbody>{past.map(p => <Row key={p.version}><td className="num nowrap">{p.at.toISOString().slice(0, 16).replace('T', ' ')} UTC</td><td>{p.note}</td><td className="wide muted">{p.parts.join(', ')}</td></Row>)}{!past.length && <tr><td colSpan={4}><div className="empty">None yet.</div></td></tr>}</tbody></Table>
      </Section>
      <Section title="From the command line" note="The same, for a file that is too large to send from the browser. Needs DATABASE_URL in .env.local."><pre className="code">npm run db -- load-research research.json{'\n'}npm run db -- undo-research</pre></Section>
    </div>
  );
}
