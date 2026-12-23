import type { KnowledgeBase } from '@/lib/types';
import { CORE_LENS, edgeCategories } from '../core';
import type { IndustryConfig } from '../types';
import { nuclearCoverage } from './coverage';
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
  supportStages: ['stage_construction', 'stage_components', 'stage_graphite', 'stage_helium', 'stage_transport', 'stage_testing', 'stage_used_fuel'],
  steps: {
    stage_1: { means: 'Finding, mining or milling uranium ore, including projects still being explored or permitted.' },
    stage_2: { means: 'Turning uranium concentrate (U3O8) into uranium hexafluoride gas (UF6).' },
    stage_3: { means: 'Raising the share of uranium-235, by centrifuge, laser or another method, for LEU, LEU+ or HALEU. Includes down-blending highly enriched uranium.' },
    stage_4: { means: 'Turning enriched UF6 back into an oxide or a metal that fuel is made from.' },
    stage_5: { means: 'Making TRISO fuel: coated uranium particles, and the pebbles or compacts pressed from them. Metal fuel, thorium bundles, molten salt and ordinary rods are not TRISO.', words: ['triso', 'coated particle', 'pebble', 'compact', 'fcm'] },
    stage_6: { means: 'Designing, developing or running reactors of any kind.' },
    stage_fuel: { means: 'Making fuel other than TRISO: rods, bundles and assemblies for water-cooled reactors, and new fuels such as metal, thorium or mixed oxide.' },
    stage_construction: { means: 'Engineering, building or managing the construction of nuclear plants.' },
    stage_components: { means: 'Making forgings, vessels, pumps, valves, turbines, controls or other equipment for nuclear plants.' },
    stage_graphite: { means: 'Making nuclear-grade graphite.' },
    stage_helium: { means: 'Producing or supplying helium.' },
    stage_transport: { means: 'Moving uranium or nuclear fuel, or making the casks and packages for it.' },
    stage_testing: { means: 'Irradiating new fuel in a test reactor or examining it afterwards.' },
    stage_used_fuel: { means: 'Storing, recycling or disposing of used fuel and nuclear waste.' },
  },
  stageLinkTypes: ['OPERATES_AT', 'SUPPLIES_URANIUM_TO', 'BLOCKED_FROM', 'SUBSTITUTES_FOR'],
  roleToLane: {
    miner: 'stage_1', uranium_origin_country: 'stage_1', converter: 'stage_2', enricher: 'stage_3',
    // a fuel maker is only at the TRISO step if a link says so: the role alone does not tell which fuel
    fuel_fabricator: 'stage_fuel', fuel_fabricator_planned: 'stage_fuel',
    reactor_developer: 'stage_6', reactor_design: 'stage_6', conventional_fuel_fabricator: 'stage_fuel',
    builder: 'stage_construction', component_manufacturer: 'stage_components', transporter: 'stage_transport', waste_manager: 'stage_used_fuel',
  },

  companyGroups: [
    ['hyperscaler', 'Hyperscalers'], ['utility', 'Utilities & offtakers'], ['offtaker_customer', 'Utilities & offtakers'],
    ['miner', 'Miners'], ['enricher', 'Enrichers'], ['converter', 'Converters'],
    ['fuel_fabricator', 'Fuel fabricators'], ['fuel_fabricator_planned', 'Fuel fabricators'],
    ['reactor_developer', 'Reactor developers'], ['conventional_fuel_fabricator', 'Fuel fabricators'], ['safety_supplier', 'Safety suppliers'], ['component_manufacturer', 'Component suppliers'],
    ['builder', 'Builders'], ['material_supplier', 'Graphite & helium'], ['transporter', 'Transport'], ['waste_manager', 'Used fuel & waste'],
  ],

  edgeCategories: edgeCategories(
    { supply: 'Fuel & reactor supply', demand: 'Power offtake' },
    ['SUPPLIES_URANIUM_TO', 'SUPPLIES_FUEL', 'SUPPLIES_ENRICHMENT', 'FABRICATES_FUEL_FOR', 'ALLOCATES_HALEU_TO', 'SUPPLIES_REACTORS_TO', 'DEVELOPS_REACTOR_MODEL', 'DEPLOYS_REACTOR_MODEL', 'SUPPLIES_EQUIPMENT_TO', 'PROVIDES_SERVICES_TO'],
  ),
  lens: {
    ...CORE_LENS,
    SUPPLIES_URANIUM_TO: { out: 'downstream', in: 'upstream' },
    SUPPLIES_FUEL: { out: 'downstream', in: 'upstream' },
    SUPPLIES_ENRICHMENT: { out: 'downstream', in: 'upstream' },
    FABRICATES_FUEL_FOR: { out: 'downstream', in: 'upstream' },
    ALLOCATES_HALEU_TO: { out: 'downstream', in: 'upstream' },
    SUPPLIES_REACTORS_TO: { out: 'downstream', in: 'upstream' },
    SUPPLIES_EQUIPMENT_TO: { out: 'downstream', in: 'upstream' },
    PROVIDES_SERVICES_TO: { out: 'downstream', in: 'upstream' },
    DEVELOPS_REACTOR_MODEL: { out: 'holdings', in: 'backers' },
    DEPLOYS_REACTOR_MODEL: { out: 'upstream', in: 'downstream' },
  },

  focus: triso,

  topics: nuclearTopics,
  overview: {
    headline: 'Who builds, fuels and funds nuclear',
    lead: 'The companies, investors, people and deals behind nuclear energy, from mine to megawatt. Pick a topic, or select a name to trace its path.',
    topics: ['haleu', 'usa_triso', 'enrichment', 'microreactors', 'ai_datacenters', 'gov_funding', 'enrichment_tech'],
    capacity: { haleu: 'haleu', usa_triso: 'fabrication', fabrication: 'fabrication' },
    race: { topic: 'microreactors', title: 'The microreactor race', note: 'Unlisted companies building small reactors, by their latest milestone', buyerRoles: ['offtaker_customer', 'utility'] },
    home: { cc: 'US', name: 'United States', people: 'Americans' },
    regions: [
      { name: 'China', ccs: ['CN'] },
      { name: 'Europe', ccs: 'AL AT BA BE BG CH CY CZ DE DK EE ES FI FR GB GR HR HU IE IS IT LT LU LV MD ME MK MT NL NO PL PT RO RS SE SI SK UA'.split(' '), note: 'Russia is counted in the rest of the world.' },
    ],
    world: { stage: 'stage_3', metric: 'world_enrichment_capacity', noun: 'enrichment capacity' },
  },
  coverage: nuclearCoverage,
  research: {
    queries: [
      'uranium mining: new mine, production result, restart or long-term supply contract with a utility',
      'companies entering the nuclear supply chain for the first time: reactor design, fuel, components or transport',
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
    stage_5: 'fabrication', stage_6: 'reactors', buyers: 'utilities', stage_fuel: 'todays_fuel', stage_construction: 'construction', stage_components: 'components',
    stage_graphite: 'graphite', stage_helium: 'helium', stage_transport: 'transport', stage_testing: 'testing', stage_used_fuel: 'used_fuel',
  },
};
