import { ApiError, bodyOf, industryOf, route, theAnalyst, writable } from '@/lib/updates/api';
import { anthropic, startAsk } from '@/lib/updates/ask';

export const maxDuration = 60;
export const POST = route(async req => {
  const b = await bodyOf(req), ind = industryOf(b.industry), question = typeof b.question === 'string' ? b.question.trim() : '';
  if (question.length < 5 || question.length > 4000) throw new ApiError(400, 'Write a question of up to 4,000 characters.');
  const { kb } = await (await writable()).read(ind);
  return { id: await startAsk(anthropic(), await theAnalyst(), ind, kb, question, new Date().toISOString().slice(0, 10)) };
});
