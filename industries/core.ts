/**
 * Defaults for the vocabulary defined in the core schema. An industry config spreads these and
 * adds the relationship types from its own overlay, so a new industry starts from a working graph.
 */
import type { EdgeCategory, IndustryConfig } from './types';

export const CORE_EDGE_TYPES = {
  ownership: ['OWNS', 'CONTROLS', 'ACQUIRED_ASSETS_OF', 'HOLDS_RIGHTS_TO', 'OPERATES', 'SITED_AT'],
  supply: ['FEEDS', 'OPERATES_AT', 'TESTED_AT', 'SUBSTITUTES_FOR'],
  demand: ['OFFTAKES_POWER_FROM', 'BACKS_PROJECT'],
  funding: ['INVESTS_IN', 'PARTICIPATES_IN_FINANCING', 'RAISED_FINANCING', 'AWARDED_FUNDING'],
  regulatory: ['REVIEWS_LICENSE_FOR', 'AUTHORIZES', 'LICENSED', 'SELECTED_PARTICIPANT', 'RUNS', 'BLOCKED_FROM'],
  other: ['PARTNERS_WITH', 'COMPETES_WITH', 'WORKS_AT', 'BOARD_MEMBER_OF'],
};

export function edgeCategories(labels: { supply: string; demand: string }, extraSupply: string[] = []): EdgeCategory[] {
  return [
    { id: 'supply', label: labels.supply, color: '--c-supply', types: [...CORE_EDGE_TYPES.supply, ...extraSupply] },
    { id: 'demand', label: labels.demand, color: '--c-demand', types: CORE_EDGE_TYPES.demand },
    { id: 'ownership', label: 'Ownership & operation', color: '--c-ownership', types: CORE_EDGE_TYPES.ownership },
    { id: 'funding', label: 'Funding & investment', color: '--c-funding', types: CORE_EDGE_TYPES.funding },
    { id: 'regulatory', label: 'Regulation & programs', color: '--c-regulatory', types: CORE_EDGE_TYPES.regulatory },
    { id: 'other', label: 'Partners, rivals & people', color: '--c-other', types: CORE_EDGE_TYPES.other },
  ];
}

export const CORE_LENS: IndustryConfig['lens'] = {
  OWNS: { out: 'holdings', in: 'backers' },
  CONTROLS: { out: 'holdings', in: 'backers' },
  ACQUIRED_ASSETS_OF: { out: 'holdings', in: 'backers' },
  HOLDS_RIGHTS_TO: { out: 'holdings', in: 'backers' },
  OPERATES: { out: 'holdings', in: 'backers' },
  SITED_AT: { out: 'holdings', in: 'holdings' },
  TESTED_AT: { out: 'partners', in: 'partners' },
  SUBSTITUTES_FOR: { out: 'rivals', in: 'rivals' },
  FEEDS: { out: 'downstream', in: 'upstream' },
  OPERATES_AT: { out: 'holdings', in: 'holdings' },
  OFFTAKES_POWER_FROM: { out: 'upstream', in: 'downstream' },
  BACKS_PROJECT: { out: 'holdings', in: 'backers' },
  INVESTS_IN: { out: 'holdings', in: 'backers' },
  PARTICIPATES_IN_FINANCING: { out: 'holdings', in: 'backers' },
  RAISED_FINANCING: { out: 'backers', in: 'holdings' },
  AWARDED_FUNDING: { out: 'holdings', in: 'backers' },
  REVIEWS_LICENSE_FOR: { out: 'oversight', in: 'oversight' },
  AUTHORIZES: { out: 'oversight', in: 'oversight' },
  LICENSED: { out: 'oversight', in: 'oversight' },
  SELECTED_PARTICIPANT: { out: 'oversight', in: 'oversight' },
  RUNS: { out: 'oversight', in: 'oversight' },
  BLOCKED_FROM: { out: 'oversight', in: 'oversight' },
  PARTNERS_WITH: { out: 'partners', in: 'partners' },
  COMPETES_WITH: { out: 'rivals', in: 'rivals' },
  WORKS_AT: { out: 'people', in: 'people' },
  BOARD_MEMBER_OF: { out: 'people', in: 'people' },
};
