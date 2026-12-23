/** The topics, each found by a rule. What a rule misses is added by hand in the picks, by topic id. */
import type { KnowledgeBase } from '@/lib/types';
import { topicHelpers, type TopicDef } from '../types';

const TRISO_TAGS = ['triso', 'haleu', 'htgr', 'pebble_bed', 'helium_cooled', 'leu_plus', 'metallization', 'deconversion', 'nuclear_graphite', 'fcm_fuel', 'hobeg_process', 'toll_fabrication'];

export function nuclearTopics(kb: KnowledgeBase): TopicDef[] {
  const { R, cc, has, role, ids, linked, byId } = topicHelpers(kb);

  const country = (codes: string[], extra: string[] = []) => () => [
    ...ids(e => codes.includes(cc(e)) || extra.includes(e.id)),
    ...ids(e => e.entity_type === 'country' && codes.some(c => e.id === 'country_' + c)),
  ];
  const stage = (sid: string, roles: string[]) => () => [
    sid,
    ...R.filter(r => r.to_id === sid && ['OPERATES_AT', 'SUPPLIES_URANIUM_TO'].includes(r.type)).map(r => r.from_id),
    ...ids(e => role(e, ...roles)),
  ];

  return [
    { id: 'usa_triso', group: 'Geography', name: 'USA TRISO', blurb: 'US fabricators, enrichers, HTGR developers and the DOE programs feeding them.',
      core: () => ids(e => cc(e) === 'US' && has(e, ...TRISO_TAGS)).concat('stage_5') },
    { id: 'china_triso', group: 'Geography', name: 'China TRISO', blurb: 'Fuel makers, labs and the pebble-bed program in China, plus their links abroad.', core: country(['CN']) },
    { id: 'canada', group: 'Geography', name: 'Canada', blurb: 'Canadian uranium, conversion, and SMR and HTGR projects.', core: country(['CA'], ['country_canada']) },
    { id: 'russia', group: 'Geography', name: 'Russia', blurb: 'Enrichment exposure to Russia and the US import ban.', core: country(['RU']) },
    { id: 'asia_pacific', group: 'Geography', name: 'Japan & Korea', blurb: 'Test reactors, graphite and heavy components from Japan and Korea.', core: country(['JP', 'KR']) },
    { id: 'europe', group: 'Geography', name: 'UK & Europe', blurb: 'Enrichers, reactor vendors and offtakers in the UK and Europe.', core: country(['GB', 'FR', 'DE', 'PL']) },
    { id: 'uranium_origins', group: 'Geography', name: 'Uranium origins', blurb: 'Kazakhstan, Australia, Uzbekistan, Namibia and other producing countries.',
      core: () => ids(e => e.entity_type === 'country' || ['KZ', 'AU', 'UZ', 'NA', 'ZA', 'GL'].includes(cc(e))) },

    { id: 'mining', group: 'Supply chain', name: 'Mining', blurb: 'Uranium miners and the countries that supply ore.', core: stage('stage_1', ['miner']) },
    { id: 'conversion', group: 'Supply chain', name: 'Conversion', blurb: 'U3O8 to UF6 converters and their capacity.', core: stage('stage_2', ['converter']) },
    { id: 'enrichment', group: 'Supply chain', name: 'Enrichment', blurb: 'Centrifuge and laser enrichers producing LEU, LEU+ and HALEU.', core: stage('stage_3', ['enricher']) },
    { id: 'deconversion', group: 'Supply chain', name: 'Deconversion', blurb: 'UF6 back to oxide or metal before fuel fabrication.', core: () => [...stage('stage_4', [])(), ...ids(e => has(e, 'deconversion', 'metallization'))] },
    { id: 'fabrication', group: 'Supply chain', name: 'TRISO fabrication', blurb: 'Kernel, coating and compact production lines, operating and planned.', core: stage('stage_5', []) },
    { id: 'todays_fuel', group: 'Supply chain', name: 'Today’s fuel', blurb: 'Rods and assemblies for the water-cooled reactors running now.', core: stage('stage_fuel', ['conventional_fuel_fabricator']) },
    { id: 'reactors', group: 'Supply chain', name: 'Reactors', blurb: 'Reactor developers, designs and the sites they deploy to.', core: () => [...stage('stage_6', ['reactor_developer', 'reactor_design'])(), ...ids(e => e.entity_type === 'product_model')] },

    { id: 'construction', group: 'Beside the chain', name: 'Construction', blurb: 'Who engineers, builds and manages the plants.', core: stage('stage_construction', ['builder']) },
    { id: 'components', group: 'Beside the chain', name: 'Vessels & components', blurb: 'Forgings, vessels, pumps, valves, turbines and controls.', core: stage('stage_components', ['component_manufacturer']) },
    { id: 'graphite', group: 'Beside the chain', name: 'Nuclear graphite', blurb: 'Blocks and pebbles that slow neutrons in high-temperature reactors.', core: stage('stage_graphite', []) },
    { id: 'helium', group: 'Beside the chain', name: 'Helium', blurb: 'The coolant of high-temperature gas reactors, and who produces it.', core: stage('stage_helium', []) },
    { id: 'transport', group: 'Beside the chain', name: 'Transport & casks', blurb: 'Who moves uranium and fuel, and who makes the approved packages.', core: stage('stage_transport', ['transporter']) },
    { id: 'testing', group: 'Beside the chain', name: 'Fuel testing', blurb: 'Reactors and labs that irradiate new fuel and examine it.', core: stage('stage_testing', []) },
    { id: 'used_fuel', group: 'Beside the chain', name: 'Used fuel & waste', blurb: 'Storage, recycling and disposal after the reactor.', core: stage('stage_used_fuel', ['waste_manager']) },

    { id: 'ai_datacenters', group: 'Demand', name: 'AI data centers', blurb: 'Hyperscalers and data-center operators buying or backing nuclear power.',
      core: () => [...ids(e => role(e, 'hyperscaler') || has(e, 'data_center_power')), ...linked(['OFFTAKES_POWER_FROM'], 'from')] },
    { id: 'utilities', group: 'Demand', name: 'Utilities & offtakers', blurb: 'Utilities and customers signing power, reactor and fuel offtake.', core: () => ids(e => role(e, 'utility', 'offtaker_customer')) },
    { id: 'defense_space', group: 'Demand', name: 'Defense & space', blurb: 'Defense microreactor programs and space power.', core: () => ids(e => has(e, 'defense_microreactor')) },

    { id: 'investors', group: 'Capital', name: 'Investment firms', blurb: 'Venture funds, hedge funds and corporate investors, and what they back.',
      core: () => ids(e => e.entity_type === 'investor' || role(e, 'investor', 'lender', 'venture_partner', 'angel_investor')).filter(id => byId.get(id)?.entity_type !== 'person') },
    { id: 'financing', group: 'Capital', name: 'Financing rounds', blurb: 'Priced rounds, debt and SPAC deals, with leads and participants.',
      core: () => [...ids(e => e.entity_type === 'financing_round'), ...linked(['RAISED_FINANCING'], 'from')] },
    { id: 'public_equities', group: 'Capital', name: 'Public equities', blurb: 'Listed names across the chain, with tickers and reported figures.', core: () => ids(e => !!e.listing?.ticker) },
    { id: 'gov_funding', group: 'Capital', name: 'Government support', blurb: 'DOE awards, HALEU allocations and procurement programs.',
      core: () => [...ids(e => e.entity_type === 'program'), ...linked(['AWARDED_FUNDING', 'ALLOCATES_HALEU_TO', 'SELECTED_PARTICIPANT'], 'to')] },

    { id: 'haleu', group: 'Technology', name: 'HALEU', blurb: 'High-assay LEU supply: enrichers, allocations and the reactors that need it.', core: () => ids(e => has(e, 'haleu')) },
    { id: 'htgr', group: 'Technology', name: 'HTGR & pebble bed', blurb: 'Helium-cooled, graphite-moderated designs that run on TRISO.', core: () => ids(e => has(e, 'htgr', 'pebble_bed', 'helium_cooled', 'nuclear_graphite')) },
    { id: 'microreactors', group: 'Technology', name: 'Microreactors', blurb: 'Factory-built units under about 20 MWe for remote, defense and data-center sites.', core: () => ids(e => has(e, 'microreactor', 'defense_microreactor')) },
    { id: 'smr', group: 'Technology', name: 'SMRs & LWRs', blurb: 'Small modular and light-water reactors competing for the same buyers.', core: () => ids(e => has(e, 'smr', 'lwr', 'leu_plus')) },
    { id: 'enrichment_tech', group: 'Technology', name: 'Centrifuge vs laser', blurb: 'Enrichment technologies, their owners and their capacity plans.', core: () => ids(e => has(e, 'centrifuge_enrichment', 'laser_enrichment')) },

    { id: 'regulation', group: 'Oversight & people', name: 'Licensing & regulation', blurb: 'Who licenses reactors and fuel, and whose applications they are reviewing.',
      core: () => [...ids(e => role(e, 'regulator', 'authorization_program')), ...linked(['AUTHORIZES', 'LICENSED', 'REVIEWS_LICENSE_FOR'], 'to')] },
    { id: 'safety', group: 'Oversight & people', name: 'Safety & oversight', blurb: 'The regulators and safety bodies that watch over nuclear plants, and who makes protection systems, radiation monitors and other safety equipment.',
      core: () => ids(e => role(e, 'safety_body', 'safety_supplier') || (role(e, 'regulator') && ['LICENSED', 'REVIEWS_LICENSE_FOR'].some(t => linked([t], 'from').includes(e.id)))) },
    { id: 'research', group: 'Oversight & people', name: 'National labs & research', blurb: 'Labs, universities and test facilities qualifying fuel and designs.',
      core: () => [...ids(e => e.entity_type === 'institution' || role(e, 'research_institution')), ...linked(['TESTED_AT'], 'to')] },
    { id: 'people', group: 'Oversight & people', name: 'People', blurb: 'Founders, executives and board members, and where they have worked.', core: () => ids(e => e.entity_type === 'person') },
  ];
}
