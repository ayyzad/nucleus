import { ApiError, bodyOf, industryOf, refresh, route, theAnalyst, writable } from '@/lib/updates/api';
import { aboutOf, anthropic, loadSession, readState } from '@/lib/updates/ask';
import { checkQuotes } from '@/lib/updates/quotes';
import { save } from '@/lib/updates/save';

export const maxDuration = 60;

/** Saves an answer, with or without its proposed changes. Everything is read back from the session, never taken from the browser. */
export const POST = route(async (req, { params }: { params: Promise<{ id: string }> }) => {
  const { id } = await params, b = await bodyOf(req), ind = industryOf(b.industry), store = await writable(), client = anthropic();
  const { session, events } = await loadSession(client, await theAnalyst(), ind, id), state = readState(id, events, session);
  const turn = typeof b.turn === 'number' ? state.turns[b.turn] : undefined;
  if (!turn || state.status === 'working') throw new ApiError(409, 'This answer is not finished yet.');
  if (b.proposal && b.proposal !== turn.proposal?.id) throw new ApiError(409, 'The proposal has changed. Look at the latest one.');
  if (!turn.answer && !b.proposal) throw new ApiError(409, 'There is nothing to save.');
  const now = new Date().toISOString(), cs = b.proposal ? turn.proposal!.change : undefined;
  const change = cs && { ...cs, sources: await checkQuotes(cs.sources) };
  const { kb, log } = await store.read(ind);
  if (log.analyses.some(a => a.session === id && a.turn === b.turn)) throw new ApiError(409, 'This answer has already been saved.');
  const saved = await save(store, ind, { change, origin: 'ask', analysis: { question: turn.question, answer: turn.answer ?? '', about: aboutOf(kb, turn), session: id, turn: b.turn as number } }, now);
  await refresh();
  return { notes: saved.applied?.notes ?? [], change: saved.applied?.entry.id ?? null };
});
