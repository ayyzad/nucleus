/**
 * npm run new-industry -- --slug lithium --name "Lithium" --stages "Mining,Refining,Cathode,Cells,Vehicles"
 * Writes a sector schema on top of the core, a starter data file in /data and a config, then registers the industry.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { KnowledgeBase } from '@/lib/types';
import { asFile } from '@/lib/updates/store';

const arg = (k: string) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : undefined; };
const slug = arg('slug'), name = arg('name') ?? slug, stages = (arg('stages') ?? 'Raw materials,Processing,Manufacturing').split(',').map(s => s.trim()).filter(Boolean);
if (!slug || !/^[a-z][a-z0-9_]*$/.test(slug)) { console.error('Usage: npm run new-industry -- --slug lithium --name "Lithium" --stages "Mining,Refining,Cells"\nThe slug may use lowercase letters, digits and underscores.'); process.exit(1); }
const at = (...p: string[]) => join(process.cwd(), ...p);
if (slug === 'research') { console.error('/research is the part of the site for research that is not about one industry. Choose another name.'); process.exit(1); }
const taken = [['industries', slug], ['schemas', `${slug}.overlay.schema.json`], ['data', `${slug}.json`]].find(p => existsSync(at(...p)));
if (taken) { console.error(`${taken.join('/')} already exists. Nothing was changed.`); process.exit(1); }

const today = new Date().toISOString().slice(0, 10);
const overlay = readFileSync(at('schemas/_template.overlay.schema.json'), 'utf8').replaceAll('__SLUG__', slug).replaceAll('__NAME__', name!);
const raw = (text: string) => ({ source_origin: 'primary_entry', promoted_from_ids: [], raw_text: text, v2_record: null });
const none = { ownership_status: 'not_applicable', operational_status: 'not_applicable', regulatory_status: 'not_applicable', status_note: null };
const entities = stages.map((s, i) => ({
  id: `stage_${i + 1}`, name: s, entity_type: 'stage', roles: ['supply_chain_stage'], description: null, location: null, status: none, listing: null, domain_specs: null, financing_details: null,
  metrics: [{ id: `stage_${i + 1}_m01`, metric_key: 'supply_chain_sequence_index', metric_type: 'sequence_order', status_kind: 'static_spec', value: i + 1, min_value: null, max_value: null, qualifier: 'exact', unit: 'index', as_of_date: null, as_of_precision: null, target_start_date: null, target_end_date: null, sources: [], raw: { raw_text: `order: ${i + 1}`, v2_metric: null } }],
  dates: [], tags: [], sources: [], raw: raw(`name=${s}`),
}));
const props = Object.fromEntries(['ownership_pct', 'amount_usd', 'min_volume', 'max_volume', 'volume_unit', 'unit_count', 'term_years', 'program_round', 'round_stage', 'is_lead', 'is_current', 'role_title', 'market_segment', 'start_date', 'end_date', 'date_precision', 'scope_note', 'status_note'].map(k => [k, null]));
const relationships = stages.slice(1).map((_, i) => ({ id: `r${String(i + 1).padStart(3, '0')}`, from_id: `stage_${i + 1}`, type: 'FEEDS', to_id: `stage_${i + 2}`, modality: 'confirmed', properties: props, sources: [], confidence: 'high', raw: raw(`stage_${i + 1} feeds stage_${i + 2}`) }));
const kb = {
  $schema: `./${slug}.overlay.schema.json`,
  meta: {
    schema_version: '1.0.0', domain: slug, previous_schema_version: null, as_of: today,
    counts: { entities: entities.length, relationships: relationships.length, sources: 0, unverified_claims: 0, open_gaps: 0 },
    canonical_units_policy: { currency: 'USD' }, domain_vocab: { roles: ['supply_chain_stage'], tags: [], units: ['index'], relationship_types: ['FEEDS'] },
    source_note: 'Every fact cites a source by id.', raw_v2_meta: null,
  },
  sources: {}, entities, relationships, unverified_claims: [], open_gaps: [],
};
const id = slug.replace(/_([a-z0-9])/g, (_, c: string) => c.toUpperCase());
const config = `import { CORE_LENS, edgeCategories } from '../core';
import { topicHelpers, type IndustryConfig } from '../types';

export const ${id}: IndustryConfig = {
  slug: '${slug}',
  name: 'Nucleus',
  sector: ${JSON.stringify(name)},
  headline: ${JSON.stringify(`The ${name} supply chain`)},
  description: 'Who makes, funds, licenses and buys each step, and what is due next.',
  files: { core: 'research_knowledge_base.core.schema.json', overlay: '${slug}.overlay.schema.json' },
  scopes: [{ id: 'all', label: 'Whole industry', ids: k => new Set(k.entities.map(e => e.id)) }],
  demandLanes: [{ id: 'buyers', name: 'Buyers', roles: ['offtaker_customer', 'hyperscaler', 'utility'] }],
  stageLinkTypes: ['OPERATES_AT'],
  // role -> stage, for companies without an OPERATES_AT link
  roleToLane: { miner: 'stage_1' },
  companyGroups: [['miner', 'Miners'], ['component_manufacturer', 'Component suppliers'], ['offtaker_customer', 'Buyers']],
  // list the relationship types your overlay adds in the second argument, and read them from both ends in \`lens\`
  edgeCategories: edgeCategories({ supply: 'Supply', demand: 'Offtake' }, []),
  lens: { ...CORE_LENS },
  topics: kb => {
    const { ids } = topicHelpers(kb);
    return [
      { id: 'listed', group: 'Money', name: 'Public equities', blurb: 'Everything with a ticker.', core: () => ids(e => !!e.listing?.ticker) },
      { id: 'capital', group: 'Money', name: 'Investors', blurb: 'Funds and financing rounds.', core: () => ids(e => ['investor', 'financing_round'].includes(e.entity_type)) },
    ];
  },
  // focus: optional. See industries/nuclear/triso.ts for a page built around one technology.
};
`;
const index = readFileSync(at('industries/index.ts'), 'utf8');
if (!/export const industries: IndustryConfig\[\] = \[\n/.test(index)) { console.error('Could not find the industries list in industries/index.ts. Nothing was changed.'); process.exit(1); }

mkdirSync(at('industries', slug)); mkdirSync(at('data'), { recursive: true });
writeFileSync(at('schemas', `${slug}.overlay.schema.json`), overlay);
writeFileSync(at('data', `${slug}.json`), asFile(slug, { kb: kb as unknown as KnowledgeBase, log: { changes: [], analyses: [] }, inbox: { runs: [], cursors: {}, signals: [], pages: [], held: [] }, picks: {} }));
writeFileSync(at('industries', slug, 'config.ts'), config);
writeFileSync(at('industries/index.ts'), index
  .replace(/(import \{ nuclear \}.*\n)/, `$1import { ${id} } from './${slug}/config';\n`)
  .replace(/(export const industries: IndustryConfig\[\] = \[\n(?:  \w+,\n)*)/, `$1  ${id},\n`));
console.log(`Created ${name} with ${stages.length} stages.
  schemas/${slug}.overlay.schema.json   your sector's roles, tags, units and link types
  industries/${slug}/config.ts          lanes, topics and colours
  data/${slug}.json                     the data: add entities, links and sources here. Git ignores this folder
Run "npm run validate" after each edit, then open /${slug}.
With a database, put the file in with: npm run db -- load data/${slug}.json
Without one, the site now shows what is in /data and no longer the sample.`);
