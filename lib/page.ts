import { notFound, redirect } from 'next/navigation';
import { cache } from 'react';
import { getIndustry } from '@/industries';
import { join, type IndustryConfig } from '@/industries/types';
import { getModel, type Model } from './model';
import { getStore, type Held } from './updates/store';

/** Which industries have data, and at which version. Asked once per page. */
export const held = cache(() => getStore().list());

/** The model takes a moment to build, so it is kept until the data moves on. */
const kept = new Map<string, { version: string; model: Promise<Model> }>();
export function modelOf(ind: IndustryConfig, h: Held): Promise<Model> {
  const had = kept.get(ind.slug);
  if (had?.version === h.version) return had.model;
  const model = getStore().read(ind).then(d => getModel(join(ind, d, h.sample)));
  kept.set(ind.slug, { version: h.version, model });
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
