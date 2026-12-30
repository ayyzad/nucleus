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
  { id: 'ideas', title: 'Ideas about it', side: 'bottom' },
  { id: 'about', title: 'What it is about', side: 'right' },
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

type Rings = ReturnType<typeof lensRings>;
/** In a company's picture the investors and the rounds get a box each, apart from whoever owns or runs it. Nobody is drawn twice. */
export function splitMoney(rings: Rings, investor: (id: string) => boolean, round: (id: string) => boolean): (Omit<Rings[number], 'id'> & { id: string })[] {
  const elsewhere = new Set(rings.filter(r => r.id !== 'backers').flatMap(r => r.ids));
  return rings.flatMap(r => {
    if (r.id !== 'backers') return [r];
    const part = (id: string, title: string, want: (id: string) => boolean) => ({ ...r, id, title, links: r.links.filter(l => want(l.other)), ids: r.ids.filter(id => !elsewhere.has(id) && want(id)) });
    return [part('investors', 'Investors', id => !round(id) && investor(id)), part('rounds', 'Funding rounds', round), part('backers', r.title, id => !round(id) && !investor(id))].filter(x => x.ids.length);
  });
}
