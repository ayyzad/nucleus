/** The JSON Schemas in /schemas, read once. */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Ajv2020, type ValidateFunction } from 'ajv/dist/2020.js';
import type { IndustryConfig } from '@/industries/types';

const read = (name: string) => JSON.parse(readFileSync(join(process.cwd(), 'schemas', name), 'utf8'));
const once = new Map<string, ValidateFunction>();
const compiled = (key: string, make: (ajv: Ajv2020) => ValidateFunction) => {
  let v = once.get(key);
  if (!v) once.set(key, (v = make(new Ajv2020({ allErrors: true, strict: false }))));
  return v;
};
/** The core schema with the industry's own layer on top. */
export const kbSchema = (ind: IndustryConfig) => compiled(`${ind.files.core} ${ind.files.overlay}`, ajv => { ajv.addSchema(read(ind.files.core)); return ajv.compile(read(ind.files.overlay)); });
/** One industry's data as a file: the knowledge base, the log, what the checks noticed, and the picks. */
export const datasetSchema = () => compiled('dataset', ajv => ajv.compile(read('dataset.schema.json')));
/** Research that is not about one industry: see lib/desk/types.ts. */
export const deskSchema = () => compiled('desk', ajv => ajv.compile(read('desk.schema.json')));
