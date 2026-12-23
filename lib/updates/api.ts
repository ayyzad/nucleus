/** Shared by the API routes: who may call, which industry, and errors in words the page can show. */
import Anthropic from '@anthropic-ai/sdk';
import { revalidatePath } from 'next/cache';
import { cookies } from 'next/headers';
import { getIndustry } from '@/industries';
import { researchMissing } from '@/lib/research/run';
import { analystOf } from './analyst';
import { dbDown } from './api-errors';
import { ChangesetError } from './apply';
import { authMode, COOKIE, sameOrigin, tokenOk } from './auth';
import { getStore } from './store';

export class ApiError extends Error { constructor(public status: number, message: string) { super(message); } }
export const industryOf = (slug: unknown) => { const i = typeof slug === 'string' ? getIndustry(slug) : undefined; if (!i) throw new ApiError(404, 'No such industry.'); return i; };
/** The store, for a request that is going to save something. */
export const writable = async () => { const s = getStore(), no = await s.blocked(); if (no) throw new ApiError(503, no); return s; };
export const theAnalyst = async () => { const a = await analystOf(getStore()); if (!a) throw new ApiError(503, 'The analyst has not been created yet. Run npm run agent on your own machine, once.'); return a; };
export const signedIn = async () => tokenOk((await cookies()).get(COOKIE)?.value);
/** Pages are kept between visits, so a save has to say that they are out of date. */
export const refresh = () => revalidatePath('/', 'layout');
export async function bodyOf(req: Request, most = 20_000): Promise<Record<string, unknown>> {
  const text = await req.text();
  if (text.length > most) throw new ApiError(413, 'That is too long.');
  try { const b = JSON.parse(text); if (b && typeof b === 'object') return b; } catch { /* fall through */ }
  throw new ApiError(400, 'The request was not readable.');
}
export const claudeKey = (env: NodeJS.ProcessEnv = process.env) => env.NODE_ENV === 'development' || !!env.ANTHROPIC_API_KEY || !!env.ANTHROPIC_AUTH_TOKEN;
export const passwordProblem = (env: NodeJS.ProcessEnv = process.env) => (authMode(env) !== 'off' ? null : env.APP_PASSWORD ? 'APP_PASSWORD is too short. Use at least 12 characters.' : 'Set APP_PASSWORD, at least 12 characters.');

const SEARCH_KEY = 'A search key';
/** What still has to be set up before the site can be written to. Names settings, never their values. */
export async function setup() {
  const store = getStore(), missing: { what: string; fix: string }[] = [], pw = passwordProblem(), no = await store.blocked();
  if (pw) missing.push({ what: 'A password', fix: pw });
  if (no) missing.push({ what: 'A place to save', fix: no });
  if (!claudeKey()) missing.push({ what: 'A Claude API key', fix: 'Set ANTHROPIC_API_KEY.' });
  if (!(await analystOf(store))) missing.push({ what: 'The analyst', fix: 'Run npm run agent on your own machine, once.' });
  const search = researchMissing();
  if (search) missing.push({ what: SEARCH_KEY, fix: search });
  return missing;
}

export function route<A extends unknown[]>(fn: (req: Request, ...rest: A) => Promise<unknown>, o: { open?: boolean } = {}) {
  return async (req: Request, ...rest: A): Promise<Response> => {
    try {
      if (req.method !== 'GET' && !sameOrigin(req.headers)) throw new ApiError(403, 'This request did not come from the site.');
      if (!o.open && !(await signedIn())) throw new ApiError(401, 'Sign in first.');
      const out = await fn(req, ...rest);
      return out instanceof Response ? out : Response.json(out, { headers: { 'cache-control': 'no-store' } });
    } catch (e) {
      const [status, error] = e instanceof ApiError ? [e.status, e.message]
        : e instanceof ChangesetError ? [409, `The data has changed since this was proposed, so it no longer fits:\n${e.problems.slice(0, 5).join('\n')}`]
          : e instanceof Anthropic.NotFoundError ? [404, 'That question is no longer available.']
            : e instanceof Anthropic.AuthenticationError || (e instanceof Error && /authentication method/i.test(e.message)) ? [503, 'Claude rejected the API key. Check ANTHROPIC_API_KEY.']
              : e instanceof Anthropic.RateLimitError ? [429, 'Claude is busy. Try again in a minute.']
                : e instanceof Anthropic.APIError ? [502, `Claude could not take the request (${e.status ?? 'no connection'}). ${e.status === 400 ? e.message.slice(0, 300) : ''}`.trim()]
                  : dbDown(e) ? [503, 'The database did not answer. Check DATABASE_URL, or try again in a moment.']
                    : [500, 'Something went wrong on the server. The host’s log has the details.'];
      if (status >= 500) console.error(e);
      return Response.json({ error }, { status, headers: { 'cache-control': 'no-store' } });
    }
  };
}
