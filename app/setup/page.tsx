import type { Metadata } from 'next';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { Head, Section } from '@/components/blocks';
import { CreateAnalyst, LoadData } from '@/components/SetupActions';
import { industries } from '@/industries';
import { fmtDate } from '@/lib/format';
import { analystOf } from '@/lib/updates/analyst';
import { researchMissing } from '@/lib/research/run';
import { claudeKey, passwordProblem, signedIn } from '@/lib/updates/api';
import { dbDown } from '@/lib/updates/api-errors';
import { readNeedsPassword } from '@/lib/updates/auth';
import { getStore } from '@/lib/updates/store';

export const metadata: Metadata = { title: 'Set-up and backup' };
export const dynamic = 'force-dynamic';

/** What the store holds, or why it cannot say. */
async function look() {
  const store = getStore();
  try {
    const held = await store.list();
    return { store, error: null, analyst: await analystOf(store), have: await Promise.all(held.flatMap(h => { const ind = industries.find(i => i.slug === h.industry); return ind ? [store.read(ind).then(d => ({ ind, sample: h.sample, meta: d.kb.meta }))] : []; })) };
  } catch (e) {
    console.error(e);
    return { store, analyst: null, have: [], error: dbDown(e) ? 'It did not answer. Check DATABASE_URL.' : 'It answered with an error. The host’s log has the details.' };
  }
}

export default async function Setup() {
  const { store, error, analyst, have } = await look(), db = store.where === 'database', inside = await signedIn(), pw = passwordProblem(), key = claudeKey(), sample = have.some(h => h.sample);
  const rows: [name: string, ok: boolean, text: ReactNode][] = [
    ['Database', db && !error, !db ? <>Not connected. In Vercel, open your project’s Storage tab, add Neon and connect it to this project. That sets <code>DATABASE_URL</code>. Then deploy again.</> : error ?? (have.length ? 'Connected.' : 'Connected. Its tables are made on the first load.')],
    ['Data', have.length > 0 && !sample, error ? 'Not known until the database answers.' : sample ? 'You are looking at the sample. Your own data replaces it completely.' : have.length ? have.map(h => `${h.ind.sector}: ${h.meta.counts.entities} entities, as of ${fmtDate(h.meta.as_of)}`).join('. ') : 'None yet. Load it below.'],
    ['Password', !pw, pw ?? (readNeedsPassword() ? 'Set. Every page asks for it. Set PUBLIC_SITE to 1 to let everyone read the site; saving and asking still need the password.' : 'Set. Anyone can read the site. Saving and asking need the password.')],
    ['Claude API key', key, key ? 'Set.' : <>Set <code>ANTHROPIC_API_KEY</code>. The Ask page and the automatic research use it.</>],
    ['Analyst', !!analyst && !analyst.outdated, !analyst ? 'Not created yet. It answers the questions on the Ask page.' : analyst.outdated ? 'Its instructions in the code have changed since it was created.' : `Ready, version ${analyst.agent_version}.`],
    ['Daily checks', (process.env.CRON_SECRET ?? '').length >= 16, (process.env.CRON_SECRET ?? '').length >= 16 ? 'Set. The host runs them once a day.' : <>Set <code>CRON_SECRET</code> to 16 or more random letters and digits, and the host runs them once a day.</>],
    ['Automatic research', !researchMissing() && key, researchMissing() ?? (!key ? 'It has a search key, and still needs the Claude API key.' : `${[process.env.EXA_API_KEY && 'Exa', process.env.FIRECRAWL_API_KEY && 'Firecrawl'].filter(Boolean).join(' and ')} set. It runs with the daily checks and ${process.env.RESEARCH_SAVE === 'review' ? 'holds everything for you' : 'adds what passes every check'}.`)],
    ['Contact for the SEC', !!process.env.SEC_CONTACT, process.env.SEC_CONTACT ? 'Set.' : <>Set <code>SEC_CONTACT</code> to an email address. The SEC asks automated visitors for one and refuses those without.</>],
  ];
  const absent = industries.filter(i => !have.some(h => h.ind.slug === i.slug && !h.sample));
  return (
    <main className="page">
      <Head title="Set-up and backup" side={have.length ? <Link className="btn" href="/">Back to the map</Link> : undefined}>What this site needs, and what is still missing. Settings are changed at your host, or in <code>.env.local</code> on your own machine.</Head>
      <div className="tw cards"><table><thead><tr><th>Part</th><th>State</th><th /></tr></thead><tbody>{rows.map(([n, ok, t]) => <tr key={n}><td className="nowrap"><b style={{ fontWeight: 600 }}>{n}</b></td><td className="nowrap">{ok ? 'Ready' : <span className="muted">To do</span>}</td><td className="wide muted" style={{ maxWidth: 'none' }}>{t}</td></tr>)}</tbody></table></div>
      {!inside && !pw && <p className="small"><Link className="link" href="/login?next=/setup">Sign in</Link> to load data, download a backup or create the analyst.</p>}
      {inside && db && !error && absent.length > 0 && <Section title="Load data" note="A backup made here or with npm run db -- export. It is checked in full before anything is saved."><LoadData names={absent.map(i => i.sector.toLowerCase())} /></Section>}
      {inside && have.length > 0 && !sample && <Section title="Backup" note="Everything as one file: the knowledge base, the log of changes, saved answers, what the checks noticed and your picks."><div className="filters">{have.map(h => <a key={h.ind.slug} className="btn" href={`/api/export?industry=${h.ind.slug}`} download>Download {h.ind.sector.toLowerCase()}</a>)}</div></Section>}
      {inside && key && !(await store.blocked()) && !error && (!analyst || analyst.outdated) && <Section title="Analyst" note="Created once in your Claude account. It costs nothing until you ask it something."><CreateAnalyst again={!!analyst} /></Section>}
    </main>
  );
}
