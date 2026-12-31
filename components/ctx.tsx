'use client';
import { createContext, useContext } from 'react';
import type { EdgeCategory, LensGroup } from '@/industries/types';
import type { IconName, MarkName } from '@/lib/explore/icons';
import type { Kind } from '@/lib/types';

export interface LaneLite { id: string; name: string; index: number; kind: 'stage' | 'demand' | 'support' | 'band' }
export interface IndustryCtx {
  slug: string; base: string; name: string; sector: string; asOf: string;
  /** The line under the name, and what the search box asks for. */
  line: string; find: string;
  /** Whether names can be starred. */
  watch: boolean;
  lanes: LaneLite[];
  categories: EdgeCategory[];
  lens: Record<string, { out: LensGroup; in: LensGroup }>;
  scopes: { id: string; label: string }[];
  focus: { name: string; slug: string } | null;
  sample: boolean;
}
export interface SearchItem { id: string; name: string; hint: string; href: string; kind: Kind | null; /** From the research: its own icon instead of the mark of its kind. */ icon?: IconName | MarkName; ticker: string | null; focus: boolean; deg: number; /** From another part of the site than the one being read. */ away?: boolean }

const Ctx = createContext<IndustryCtx | null>(null);
export const IndustryProvider = Ctx.Provider;
export function useInd() {
  const c = useContext(Ctx);
  if (!c) throw new Error('useInd must be used inside an industry layout');
  return c;
}
