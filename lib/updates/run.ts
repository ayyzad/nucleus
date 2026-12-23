import { join, type IndustryConfig } from '@/industries/types';
import { fold, runChecks } from './checks';
import { claudeKey } from './api';
import { save } from './save';
import { liveJudges } from './steps';
import type { Store } from './store';

/** One pass: run the checks that are due or named, add what they noticed to the inbox, then apply the few changes that need no judgement. */
export async function runAndSave(store: Store, ind: IndustryConfig, o: { only?: string[]; force?: boolean; all?: boolean } = {}) {
  const now = new Date().toISOString(), out = await runChecks(join(ind, await store.read(ind)), { now, judges: claudeKey() ? liveJudges() : null, ...o });
  const ran = out.map(x => x.run), found = ran.reduce((n, r) => n + r.found, 0), failed = ran.filter(r => !r.ok), changes = out.flatMap(x => x.change ?? []);
  // the checks can take minutes, so the results go into the inbox as it is now, not as it was when they started
  if (ran.length) await save(store, ind, { inbox: (inbox, kb) => fold(inbox, kb, out, now.slice(0, 10)), origin: 'check', message: `Checks: ${found} new, ${failed.length} failed` }, now);
  for (const change of changes) await save(store, ind, { change, origin: 'check' }, now);
  return { ran, found, failed, changes };
}
