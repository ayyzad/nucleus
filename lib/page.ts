import { notFound, redirect } from 'next/navigation';
import { getIndustry } from '@/industries';
import { join, type IndustryConfig } from '@/industries/types';
import { dataAt, index } from './live';
import { getModel, type Model } from './model';
import { stampOf } from './updates/pg';
import type { Held } from './updates/store';

/** Which industries have data, and at which version. */
export const held = async () => (await index()).data;

/** The model takes a moment to build, so it is kept until the data moves on. */
const kept = new Map<string, { stamp: string; model: Promise<Model> }>();
export function modelOf(ind: IndustryConfig, h: Held): Promise<Model> {
  const had = kept.get(ind.slug), stamp = stampOf(h);
  if (had?.stamp === stamp) return had.model;
  const model = dataAt(ind, h).then(d => getModel(join(ind, d, h.sample)));
  kept.set(ind.slug, { stamp, model });
  model.catch(() => { if (kept.get(ind.slug)?.model === model) kept.delete(ind.slug); });
  return model;
}

/** Every page starts here: resolve the industry from the URL and return its model. */
export async function load<P extends { industry: string }>(params: Promise<P>) {
  const p = await params, config = getIndustry(p.industry);
  if (!config) notFound();
  const h = (await held()).find(x => x.industry === config.slug);
  if (!h) redirect('/start');
  const m = await modelOf(config, h);
  return { m, ind: m.ind, p, base: `/${config.slug}` };
}
export type PageProps<P = object> = { params: Promise<{ industry: string } & P> };
/** No page is made at build time, so a build never needs the database. Each one is made on its first visit and then kept. */
export const onFirstVisit = () => [];
