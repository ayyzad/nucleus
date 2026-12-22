import { ApiError, bodyOf, industryOf, route, theAnalyst } from '@/lib/updates/api';
import { advance, anthropic, loadSession, readState, say } from '@/lib/updates/ask';
import { getStore } from '@/lib/updates/store';

export const maxDuration = 60;
type P = { params: Promise<{ id: string }> };

/** Current state of one question. Also answers any proposal the agent is waiting on, so the page only has to keep asking. */
export const GET = route(async (req, { params }: P) => {
  const { id } = await params, ind = industryOf(new URL(req.url).searchParams.get('industry')), client = anthropic(), store = getStore(), analyst = await theAnalyst();
  let { session, events } = await loadSession(client, analyst, ind, id);
  if (await advance(client, ind, id, events, () => store.read(ind), new Date().toISOString())) ({ session, events } = await loadSession(client, analyst, ind, id));
  const state = readState(id, events, session);
  if (state.status === 'working') return { ...state, saved: [] };
  const { log } = await store.read(ind);
  return { ...state, saved: log.analyses.filter(a => a.session === id).map(a => ({ turn: a.turn, change: a.change })) };
});

export const POST = route(async (req, { params }: P) => {
  const { id } = await params, b = await bodyOf(req), ind = industryOf(b.industry), client = anthropic();
  await loadSession(client, await theAnalyst(), ind, id);
  if (typeof b.text === 'string' && b.text.trim().length >= 2 && b.text.length <= 4000) await say(client, id, { type: 'user.message', content: [{ type: 'text', text: b.text.trim() }] });
  else if (typeof b.confirm === 'string' && typeof b.allow === 'boolean') await say(client, id, { type: 'user.tool_confirmation', tool_use_id: b.confirm, result: b.allow ? 'allow' : 'deny', ...(b.allow ? {} : { deny_message: 'The person declined this step. Carry on without it.' }) });
  else throw new ApiError(400, 'Write a follow-up of up to 4,000 characters.');
  return { ok: true };
});
