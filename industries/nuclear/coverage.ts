import type { Entity } from '@/lib/types';
import type { CoverageConfig, Need } from '../types';

const figure = (id: string, label: string, ...types: string[]): Need => ({ id, label, has: held => held.some(e => e.metrics.some(x => types.includes(x.metric_type))) });
const tag = (e: Entity, ...tags: string[]) => e.tags.some(t => tags.includes(t));
const license: Need = { id: 'license', label: 'License', has: held => held.some(e => !['unknown', 'not_applicable'].includes(e.status.regulatory_status)) };

/** What a complete record holds at each step of the fuel chain, besides what every company needs. */
export const nuclearCoverage: CoverageConfig = {
  needs: {
    stage_1: [figure('output', 'Yearly output', 'production_capacity_mass', 'market_share', 'material_mass')],
    stage_2: [figure('output', 'Capacity', 'production_capacity_mass'), license],
    stage_3: [figure('output', 'Capacity', 'production_capacity_mass', 'enrichment_assay_cap'), { id: 'method', label: 'Technology', has: held => held.some(e => tag(e, 'centrifuge_enrichment', 'laser_enrichment')) }, license],
    stage_4: [figure('output', 'Capacity', 'production_capacity_mass'), license],
    stage_fuel: [figure('output', 'Capacity', 'production_capacity_mass', 'production_capacity_items'), license],
    stage_5: [figure('output', 'Capacity', 'production_capacity_mass', 'production_capacity_items'), { id: 'method', label: 'Fuel type', has: held => held.some(e => tag(e, 'triso', 'metallic_fuel', 'fcm_fuel', 'thorium', 'lwr', 'haleu', 'leu_plus')) }, license],
    stage_6: [figure('output', 'Reactor size', 'power_output_electric', 'power_output_thermal'), { id: 'method', label: 'Design', has: held => held.some(e => e.entity_type === 'product_model' || tag(e, 'htgr', 'lwr', 'molten_salt', 'sodium_cooled', 'helium_cooled', 'pebble_bed', 'microreactor', 'smr')) }, license],
    buyers: [figure('output', 'Power wanted', 'power_output_electric', 'unit_count')],
    stage_used_fuel: [license],
  },
  end: 'stage_6',
  either: { name: 'Fuel fabrication', steps: ['stage_fuel', 'stage_5'] },
  // makers of ordinary fuel turn the gas back into powder themselves
  optional: ['stage_4'],
};
