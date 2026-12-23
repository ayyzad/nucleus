/**
 * The model that reads pages, through OpenRouter. In a blind test on four pages it found more of what mattered than the
 * Claude models, for about a cent a page. It is optional: without OPENROUTER_API_KEY a small Claude model reads, and
 * either way the stronger Claude model checks every fact. OpenRouter speaks Claude's own request format.
 */
import Anthropic from '@anthropic-ai/sdk';
import type { AskClaude, Spend } from './claude';

export const READER = 'mistralai/mistral-5-flash';
/** US dollars per million tokens, for an answer that does not say what it cost. */
const PRICE = [0.105, 0.3];
/** Longest wait for one answer. After that the next reader takes the page. */
const WAIT = 90_000;

export const readerKey = (env: NodeJS.ProcessEnv = process.env) => env.OPENROUTER_API_KEY?.trim() || null;

export function openRouter(key: string, spend: Spend, signal?: AbortSignal, get?: typeof fetch): AskClaude {
  const client = new Anthropic({ apiKey: null, authToken: key, baseURL: 'https://openrouter.ai/api', maxRetries: 1, ...(get ? { fetch: get } : {}) });
  // a refused key or an empty account stays that way for the whole run
  let dead: Error | null = null;
  return async body => {
    if (dead) throw dead;
    const limit = AbortSignal.timeout(WAIT);
    try {
      const m = await client.beta.messages.create({ model: READER, ...body, tools: body.tools?.map(t => { const x = { ...t }; delete (x as { eager_input_streaming?: unknown }).eager_input_streaming; return x; }), stream: false }, { signal: signal ? AbortSignal.any([limit, signal]) : limit, timeout: WAIT });
      const cost = (m.usage as { cost?: unknown }).cost;
      spend.usd += typeof cost === 'number' ? cost : (m.usage.input_tokens * PRICE[0] + m.usage.output_tokens * PRICE[1]) / 1e6;
      return m;
    } catch (e) {
      if (signal?.aborted) throw e;
      const status = e instanceof Anthropic.APIError ? e.status : undefined;
      const why = new Error(status === 402 || (status === 403 && /limit|credit/i.test(String((e as Error).message))) ? 'The OpenRouter key is out of credit.' : status === 401 || status === 403 ? 'OpenRouter refused the key. Check OPENROUTER_API_KEY.' : limit.aborted || e instanceof Anthropic.APIConnectionTimeoutError ? 'OpenRouter took too long to answer.' : `OpenRouter could not answer (${status ?? 'no connection'}).`);
      if (status === 401 || status === 402 || status === 403) dead = why;
      throw why;
    }
  };
}
