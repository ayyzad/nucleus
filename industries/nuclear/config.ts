import type { KnowledgeBase } from '@/lib/types';
import { CORE_LENS, edgeCategories } from '../core';
import type { IndustryConfig } from '../types';
import { triso } from './triso';
import { nuclearTopics } from './topics';

const TRISO_TAGS = ['triso', 'haleu', 'htgr', 'pebble_bed', 'helium_cooled', 'leu_plus', 'metallization', 'deconversion', 'nuclear_graphite'];

function trisoIds(k: KnowledgeBase, picked: Set<string>) {
  return new Set(k.entities.filter(e => picked.has(e.id) || e.tags.some(t => TRISO_TAGS.includes(t))).map(e => e.id));
}
const always = (k: KnowledgeBase) =>
  k.entities.filter(e => e.entity_type === 'stage' || e.entity_type === 'country' || e.roles.includes('regulator')).map(e => e.id);

export const nuclear: IndustryConfig = {
  slug: 'nuclear',
  name: 'Nucleus',
  sector: 'Nuclear',
  headline: 'The nuclear fuel economy',
  description: 'Mining to megawatts: who makes, funds, licenses and buys each step, and what is due next.',
  files: {
    core: 'research_knowledge_base.core.schema.json',
    overlay: 'nuclear_triso.overlay.schema.v3.5.json',
  },

  scopes: [
    { id: 'all', label: 'Whole fuel cycle', ids: k => new Set(k.entities.map(e => e.id)) },
    { id: 'triso', label: 'TRISO & HALEU chain', ids: (k, extra) => new Set([...trisoIds(k, extra('triso')), ...always(k)]) },
    {
      id: 'broader', label: 'Broader fuel cycle', ids: (k, extra) => {
        const triso = trisoIds(k, extra('triso'));
        const core = new Set(k.entities.filter(e => !triso.has(e.id)).map(e => e.id));
        const out = new Set([...core, ...always(k)]);
        k.relationships.forEach(r => { if (core.has(r.from_id)) out.add(r.to_id); if (core.has(r.to_id)) out.add(r.from_id); });
        return out;
      },
    },
  ],

  demandLanes: [{ id: 'buyers', name: 'Power buyers', roles: ['utility', 'hyperscaler', 'offtaker_customer'] }],
  stageLinkTypes: ['OPERATES_AT', 'SUPPLIES_URANIUM_TO', 'BLOCKED_FROM', 'SUBSTITUTES_FOR'],
  roleToLane: {
    miner: 'stage_1', uranium_origin_country: 'stage_1', converter: 'stage_2', enricher: 'stage_3',
    fuel_fabricator: 'stage_5', fuel_fabricator_planned: 'stage_5',
    reactor_developer: 'stage_6', reactor_design: 'stage_6', component_manufacturer: 'stage_6',
  },

  companyGroups: [
    ['hyperscaler', 'Hyperscalers'], ['utility', 'Utilities & offtakers'], ['offtaker_customer', 'Utilities & offtakers'],
    ['miner', 'Miners'], ['enricher', 'Enrichers'], ['converter', 'Converters'],
    ['fuel_fabricator', 'Fuel fabricators'], ['fuel_fabricator_planned', 'Fuel fabricators'],
    ['reactor_developer', 'Reactor developers'], ['component_manufacturer', 'Component suppliers'],
  ],

  edgeCategories: edgeCategories(
    { supply: 'Fuel & reactor supply', demand: 'Power offtake' },
    ['SUPPLIES_URANIUM_TO', 'SUPPLIES_FUEL', 'SUPPLIES_ENRICHMENT', 'FABRICATES_FUEL_FOR', 'ALLOCATES_HALEU_TO', 'SUPPLIES_REACTORS_TO', 'DEVELOPS_REACTOR_MODEL', 'DEPLOYS_REACTOR_MODEL'],
  ),
  lens: {
    ...CORE_LENS,
    SUPPLIES_URANIUM_TO: { out: 'downstream', in: 'upstream' },
    SUPPLIES_FUEL: { out: 'downstream', in: 'upstream' },
    SUPPLIES_ENRICHMENT: { out: 'downstream', in: 'upstream' },
    FABRICATES_FUEL_FOR: { out: 'downstream', in: 'upstream' },
    ALLOCATES_HALEU_TO: { out: 'downstream', in: 'upstream' },
    SUPPLIES_REACTORS_TO: { out: 'downstream', in: 'upstream' },
    DEVELOPS_REACTOR_MODEL: { out: 'holdings', in: 'backers' },
    DEPLOYS_REACTOR_MODEL: { out: 'upstream', in: 'downstream' },
  },

  supportRoles: ['component_manufacturer'],
  focus: triso,

  topics: nuclearTopics,
  research: {
    queries: [
      'TRISO fuel: new production line, supply contract, license or test result',
      'HALEU supply: enrichment contract, delivery, allocation or new plant',
      'uranium enrichment or conversion plant: funding, license or construction milestone',
      'venture capital funding round for a nuclear reactor or nuclear fuel startup',
      'nuclear reactor or fuel company IPO, SPAC merger, acquisition or share offering',
      'advanced reactor or microreactor: criticality, construction permit, NRC approval or first power',
      'data center or utility signs nuclear power agreement with a reactor developer',
      'nuclear fuel or reactor company appoints chief executive, chief financial officer or board member',
      'Department of Energy award or loan for nuclear fuel or advanced reactors',
    ],
  },
  laneTopic: {
    stage_1: 'mining', stage_2: 'conversion', stage_3: 'enrichment', stage_4: 'deconversion',
    stage_5: 'fabrication', stage_6: 'reactors', buyers: 'utilities',
  },
};
