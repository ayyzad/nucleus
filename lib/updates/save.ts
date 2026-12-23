/** Read, apply, gate, write. The only path into the knowledge base. */
import type { Dataset, IndustryConfig, Picks } from '@/industries/types';
import type { KnowledgeBase } from '@/lib/types';
import { applyChangeset, ChangesetError } from './apply';
import { problemsIn } from './gate';
import { StaleError, type Store } from './store';
import type { Analysis, Applied, Changeset, Inbox, Origin } from './types';

export function dryRun(ind: IndustryConfig, snap: Dataset, cs: Changeset, origin: Origin, now: string): Applied {
  const out = applyChangeset(snap.kb, cs, origin, now);
  const problems = problemsIn(ind, { ...snap, kb: out.kb });
  if (problems.length) throw new ChangesetError(problems);
  return out;
}

export async function save(store: Store, ind: IndustryConfig, input: { change?: Changeset; /** Save only onto this version of the data, the one the change was judged against. Fails with StaleError otherwise. */ on?: string; analysis?: Omit<Analysis, 'id' | 'at' | 'change'>; inbox?: (old: Inbox, kb: KnowledgeBase) => Inbox; picks?: (old: Picks) => Picks; origin: Origin; message?: string }, now = new Date().toISOString()): Promise<{ applied: Applied | null }> {
  for (let tries = 0; ; tries++) {
    const snap = await store.read(ind), a = input.analysis;
    if (input.on !== undefined && snap.version !== input.on) throw new StaleError();
    if (a?.session && snap.log.analyses.some(x => x.session === a.session && x.turn === a.turn)) throw new ChangesetError(['This answer has already been saved.']);
    const applied = input.change ? dryRun(ind, snap, input.change, input.origin, now) : null;
    if (applied) while (snap.log.changes.some(c => c.id === applied.entry.id)) applied.entry.id += 'b';
    const picks = input.picks?.(snap.picks);
    if (picks) { const problems = problemsIn(ind, { ...snap, kb: applied?.kb ?? snap.kb, picks }); if (problems.length) throw new ChangesetError(problems); }
    const log = applied || input.analysis ? {
      changes: applied ? [applied.entry, ...snap.log.changes] : snap.log.changes,
      analyses: input.analysis ? [{ id: `ana_${now.replace(/\D/g, '').slice(0, 14)}`, at: now, change: applied?.entry.id ?? null, ...input.analysis }, ...snap.log.analyses] : snap.log.analyses,
    } : undefined;
    try {
      await store.write(ind, snap.version, { kb: applied?.kb, log, picks, inbox: input.inbox?.(snap.inbox, applied?.kb ?? snap.kb) }, input.message ?? `${input.change?.title ?? input.analysis?.question ?? 'update'}`.slice(0, 200));
      return { applied };
    } catch (e) { if (!(e instanceof StaleError) || input.on !== undefined || tries >= 9) throw e; await new Promise(r => setTimeout(r, 40 * Math.random() * (tries + 1))); }
  }
}
