import Link from 'next/link';
import { redirect } from 'next/navigation';
import { homeOf, industries } from '@/industries';
import { held } from '@/lib/page';

export const dynamic = 'force-dynamic';

/** The list of industries, or how to load the first data. With one industry `/` is its overview instead: see proxy.ts. */
export default async function Start() {
  const have = new Set((await held()).map(h => h.industry)), list = industries.filter(i => have.has(i.slug));
  if (!list.length) return (
    <main className="page">
      <h1>No data yet</h1>
      <p className="muted" style={{ maxWidth: '60ch' }}>The database is connected and empty. Load a data file from your own machine, with <code>DATABASE_URL</code> in <code>.env.local</code>:</p>
      <pre className="code">npm run db -- load data/{industries[0].slug}.json</pre>
    </main>
  );
  if (list.length === 1) redirect(homeOf(list[0].slug));
  return (
    <main className="page">
      <h1>Industries</h1>
      <div className={`cells ${list.length % 3 ? 'c2' : 'c3'}`}>
        {list.map(i => <Link className="topic" key={i.slug} href={`/${i.slug}`}><h3>{i.sector}</h3><p>{i.description}</p></Link>)}
      </div>
    </main>
  );
}
