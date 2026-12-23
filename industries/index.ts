/** Register an industry here and every page is generated for it at /[slug]. */
import type { IndustryConfig } from './types';
import { nuclear } from './nuclear/config';

export const industries: IndustryConfig[] = [
  nuclear,
];

export const getIndustry = (slug: string) => industries.find(i => i.slug === slug);

/** With one industry the site is about that, so its overview is the home page. With several, each has its own at /[slug]. */
export const homeOf = (slug: string) => (industries.length === 1 ? '/' : `/${slug}`);
