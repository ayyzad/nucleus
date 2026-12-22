/** The tests run on the made-up data in /sample, so they pass on a fresh copy and never depend on yours. */
import { readFileSync } from 'node:fs';
import { industries } from '@/industries';
import { join, type Dataset } from '@/industries/types';
import { inboxOf } from '@/lib/updates/types';

export const config = industries.find(i => i.slug === 'nuclear')!;
export const sample = (): Dataset => { const { kb, log, inbox, picks } = JSON.parse(readFileSync('sample/nuclear.json', 'utf8')); return { kb, log, inbox: inboxOf(inbox), picks }; };
export const ind = join(config, sample());
