import type { LensGroup } from '@/industries/types';
import type { GEdge } from './types';

export const LENS: { id: LensGroup; title: string; side: 'left' | 'right' | 'top' | 'bottom' }[] = [
  { id: 'upstream', title: 'Supplies it', side: 'left' },
  { id: 'backers', title: 'Owns, runs or funds it', side: 'left' },
  { id: 'downstream', title: 'It supplies', side: 'right' },
  { id: 'holdings', title: 'It owns, runs or funds', side: 'right' },
  { id: 'people', title: 'People', side: 'top' },
  { id: 'oversight', title: 'Regulators and programs', side: 'top' },
  { id: 'partners', title: 'Partners', side: 'bottom' },
  { id: 'rivals', title: 'Competitors', side: 'bottom' },
];

/** A person is not supplied or owned, so their page words it differently. */
const PERSON: Partial<Record<LensGroup, string>> = { people: 'Jobs and boards', holdings: 'Deals and holdings', backers: 'Behind them', partners: 'Connected to' };
export const lensTitle = (l: { id: LensGroup; title: string }, person: boolean) => (person && PERSON[l.id]) || l.title;

type LensMap = Record<string, { out: LensGroup; in: LensGroup }>;
export const lensGroup = (lens: LensMap, e: Pick<GEdge, 'type' | 'from'>, id: string): LensGroup => {
  const l = lens[e.type];
  return l ? (e.from === id ? l.out : l.in) : 'partners';
};

/** Neighbours of an entity, grouped by what they are to it. */
export function lensRings(lens: LensMap, edges: GEdge[], id: string, person = false) {
  return LENS.map(l => ({
    ...l, title: lensTitle(l, person), links: edges.filter(e => (e.from === id || e.to === id) && lensGroup(lens, e, id) === l.id).map(e => ({ e, other: e.from === id ? e.to : e.from })),
  })).filter(l => l.links.length).map(l => ({ ...l, ids: [...new Set(l.links.map(x => x.other))] }));
}
