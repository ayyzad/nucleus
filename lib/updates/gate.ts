/** The gate everything must pass before it is saved: schemas, references, counts and site config. */
import { join, type Dataset, type IndustryConfig } from '@/industries/types';
import { configCheck, integrity } from '@/lib/check';
import { datasetSchema, kbSchema } from '@/lib/schemas';
import { ChangesetError } from './apply';
import { inboxOf } from './types';

export function problemsIn(ind: IndustryConfig, data: Dataset): string[] {
  const { kb } = data, check = kbSchema(ind);
  const at = (p: string) => {
    const [, list, i] = p.split('/');
    const row = list === 'entities' ? kb.entities[+i] : list === 'relationships' ? kb.relationships[+i] : null;
    return row ? `${row.id}${p.slice(`/${list}/${i}`.length)}` : p || '/';
  };
  const schema = check(kb) ? [] : (check.errors ?? []).map(e => {
    const p = e.params as { allowedValues?: unknown[]; additionalProperty?: string };
    return `schema: ${at(e.instancePath)} ${e.message}${p.additionalProperty ? ` (${p.additionalProperty})` : ''}${p.allowedValues ? `: ${p.allowedValues.join(', ')}` : ''}`;
  });
  return [...new Set([...schema, ...integrity(kb).map(x => `data: ${x}`), ...configCheck(join(ind, data)).map(x => `config: ${x}`)])];
}

/** Reads a whole industry from a file someone hands in. Throws with every reason it does not fit. */
export function parseDataset(raw: unknown, find: (slug: string) => IndustryConfig | undefined): { ind: IndustryConfig; data: Dataset; version?: string } {
  const check = datasetSchema();
  if (!check(raw)) throw new ChangesetError((check.errors ?? []).map(e => `file: ${e.instancePath || '/'} ${e.message}`));
  const { industry, version, kb, log, inbox, picks } = raw as Dataset & { industry: string; version?: string }, ind = find(industry), data = { kb, log, inbox: inboxOf(inbox), picks };
  if (!ind) throw new ChangesetError([`file: there is no config for "${industry}" in /industries`]);
  const problems = problemsIn(ind, data);
  if (problems.length) throw new ChangesetError(problems);
  return { ind, data, version };
}
