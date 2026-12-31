import type { Metadata } from 'next';
import { Top } from '@/components/explore/Library';
import { Cell, Grid } from '@/components/layout';
import { desk } from '@/lib/desk/page';

export const metadata: Metadata = { title: 'Reports' };

export default async function Reports() {
  const m = await desk('/reports'), { reports } = m.d, groups = [...new Set(reports.map(r => r.group))];
  return (
    <div className="page">
      <Top m={m} at="reports" title="Reports">The full pages behind this research. They open in a new tab, and only for people they are shared with.</Top>
      {reports.length ? <Grid cols={2} className="even">{groups.map(g => <Cell flush key={g} title={g}><ul className="rows">{reports.filter(r => r.group === g).map(r => <li key={r.url}><a className="head-l" href={r.url} target="_blank" rel="noopener noreferrer">{r.title}</a><p className="muted">{r.what}</p></li>)}</ul></Cell>)}</Grid> : <p className="empty">No reports yet, or none that are open to you.</p>}
    </div>
  );
}
