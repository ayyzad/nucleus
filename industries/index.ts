/** Register an industry here and every page is generated for it at /[slug]. */
import type { IndustryConfig } from './types';
import { nuclear } from './nuclear/config';

export const industries: IndustryConfig[] = [
  nuclear,
];

export const getIndustry = (slug: string) => industries.find(i => i.slug === slug);
