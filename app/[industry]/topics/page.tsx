import type { Metadata } from 'next';
import Link from 'next/link';
import { Head, Section } from '@/components/blocks';
import { FocusMark } from '@/components/ui';
import { load, type PageProps } from '@/lib/page';

export const metadata: Metadata = { title: 'Topics' };
export default async function Topics({ params }: PageProps) {
  const { m, ind, base } = await load(params);
  const groups = [...new Set(m.topics.map(t => t.group))];
  return (
    <div className="page">
      <Head title="Topics">Thematic cuts through the same data. The bar under each topic shows what kinds of links it is made of.</Head>
      {groups.map(g => (
        <Section key={g} title={g}>
          <div className="cells topics">
            {m.topics.filter(t => t.group === g).map(t => {
              const next = m.upcoming.filter(e => t.coreSet.has(e.entity)).length;
              const hot = t.core.filter(id => m.focusCore.has(id)).length;
              const mix = ind.edgeCategories.map(c => ({ c, n: t.rels.filter(r => m.catOf(r.type) === c.id).length })).filter(x => x.n);
              return (
                <Link className="topic" key={t.id} href={`${base}/topics/${t.id}`}>
                  <h3>{t.name} {hot >= t.core.length / 2 && <FocusMark />}</h3><span className="num">{t.core.length}</span>
                  <p>{t.blurb} <span className="faint">{t.rels.length} links{next ? `, ${next} dates ahead` : ''}</span></p>
                  <span className="mix" role="img" aria-label={mix.map(x => `${x.c.label}: ${x.n}`).join(', ')} title={mix.map(x => `${x.c.label}: ${x.n}`).join('\n')}>{mix.map(x => <i key={x.c.id} style={{ flex: x.n, background: `var(${x.c.color})` }} />)}</span>
                </Link>);
            })}
          </div>
        </Section>
      ))}
      <div className="key">{ind.edgeCategories.map(c => <span key={c.id}><i style={{ width: 14, height: 4, background: `var(${c.color})` }} />{c.label}</span>)}</div>
    </div>
  );
}
