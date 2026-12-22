import Link from 'next/link';
export default function NotFound() {
  return <main className="page"><h1>That page is not in the map</h1><p className="muted">The entity or topic may have been renamed in the data file.</p><Link className="btn" href="/">Go to the overview</Link></main>;
}
