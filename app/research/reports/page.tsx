import type { Metadata } from 'next';
import { Cell, Grid, Head } from '@/components/layout';
import { desk } from '@/lib/desk/page';

export const metadata: Metadata = { title: 'Reports' };

export default async function Reports() {
  const { d: { reports } } = await desk('/reports'), groups = [...new Set(reports.map(r => r.group))];
  return (
    <div className="page">
      <Head title="Reports">The full pages behind this research. They open in a new tab, and only for people they are shared with.</Head>
      {reports.length ? <Grid cols={2} className="even">{groups.map(g => <Cell flush key={g} title={g}><ul className="rows">{reports.filter(r => r.group === g).map(r => <li key={r.url}><a className="head-l" href={r.url} target="_blank" rel="noopener noreferrer">{r.title}</a><p className="muted">{r.what}</p></li>)}</ul></Cell>)}</Grid> : <p className="empty">No reports yet, or none that are open to you.</p>}
    </div>
  );
}
