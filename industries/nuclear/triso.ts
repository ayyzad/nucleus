import type { FocusConfig } from '../types';

const TAGS = ['triso', 'fcm_fuel', 'hobeg_process'];

export const triso: FocusConfig = {
  slug: 'triso',
  name: 'TRISO',
  headline: 'TRISO fuel',
  description: 'Coated-particle fuel, from the HALEU that goes in to the reactors that run on it.',
  layers: [
    { name: 'Uranium kernel', job: 'The fuel itself, usually HALEU', r: 58, fill: 'var(--accent)' },
    { name: 'Porous carbon buffer', job: 'Makes room for fission gas', r: 92, fill: 'var(--surface-3)' },
    { name: 'Inner pyrolytic carbon', job: 'Seals the kernel before the next coat', r: 114, fill: 'var(--faint)' },
    { name: 'Silicon carbide', job: 'The pressure vessel: holds the waste in', r: 134, fill: 'var(--text)' },
    { name: 'Outer pyrolytic carbon', job: 'Protects the shell, bonds to graphite', r: 156, fill: 'var(--faint)' },
  ],
  core: kb => kb.entities.filter(e => e.tags.some(t => TAGS.includes(t))).map(e => e.id),
  // which plants go on each chart, and what the chart leaves out, is picked in the data
  capacity: [
    { id: 'fabrication', title: 'TRISO fabrication capacity', unit: 'MTU/yr' },
    { id: 'haleu', title: 'HALEU production', unit: 'MTU/yr' },
  ],
  pairing: {
    title: 'Who fuels whom',
    note: 'The reactor developer buys the enriched uranium, then a TRISO maker turns it into fuel.',
    userRoles: ['reactor_developer'],
    makerRoles: ['fuel_fabricator', 'fuel_fabricator_planned'],
    makerTypes: ['SUPPLIES_FUEL', 'FABRICATES_FUEL_FOR'],
    inputTypes: ['SUPPLIES_ENRICHMENT'],
    allocationTypes: ['ALLOCATES_HALEU_TO'],
    buyerTypes: ['SUPPLIES_REACTORS_TO'],
    otherSegments: ['large_reactor'],
    labels: { user: 'Reactor developer', maker: 'TRISO maker', input: 'Enrichment', allocation: 'DOE HALEU rounds', buyer: 'Buyers and sites' },
  },
};
