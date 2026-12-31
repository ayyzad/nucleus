/**
 * Puts the best matches in a better order, by asking a small ranking model through Vercel's AI Gateway. It reads the search
 * and each match together, which find.ts cannot. Search never waits for it and never needs it: over a limit, without a key or
 * when it is slow, the order stays as find.ts made it.
 */
import { getVercelOidcToken } from '@vercel/oidc';
import { find, type Finder, type Hit } from './find';

/** The first one did best in our test. The second takes over when the first is at its limit. */
const MODELS = ['voyage/rerank-3-lite', 'cohere/rerank-v5-fast'];
/** How many matches it reads. */
const READ = 40;
/** Vercel's free credit allows this many questions a minute for each model, from everyone together. */
const A_MINUTE = 5, MINUTE = 60_000;
/** Longer than this and the reader has moved on. */
const WAIT = 1500;
/** Answers to keep for each version of the data. */
const KEPT = 500;

/** On Vercel the site proves who it is by itself. Anywhere else it needs a key of its own. */
const key = async () => process.env.AI_GATEWAY_API_KEY?.trim() || await getVercelOidcToken().catch(() => null);

export interface Ways { fetch: typeof fetch; key: () => Promise<string | null>; now: () => number }
export function ranker({ fetch, key, now }: Ways) {
  const asked = new Map<string, number[]>(), kept = new WeakMap<Finder, Map<string, Promise<Hit[] | null>>>();
  /** Counts a question, if the model still has room for one in this minute. */
  const room = (model: string) => {
    const last = (asked.get(model) ?? []).filter(t => now() - t < MINUTE), free = last.length < A_MINUTE;
    if (free) last.push(now());
    asked.set(model, last);
    return free;
  };
  async function order(query: string, documents: string[]): Promise<number[] | null> {
    const token = await key();
    if (!token) return null;
    const signal = AbortSignal.timeout(WAIT);
    for (const model of MODELS) {
      if (!room(model)) continue;
      try {
        const res = await fetch('https://ai-gateway.vercel.sh/v2/rerank', { method: 'POST', signal, headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: JSON.stringify({ model, query, documents }) });
        if (!res.ok) { console.warn(`ranking: ${model} answered ${res.status}`); continue; }
        const { results } = await res.json() as { results: { index: number }[] };
        return results.map(r => r.index);
      } catch (e) {
        console.warn(`ranking: ${model} failed, ${e instanceof Error ? e.name : e}`);
        if (signal.aborted) return null;
      }
    }
    return null;
  }
  async function fresh(f: Finder, q: string, trust: number): Promise<Hit[] | null> {
    const hits = find(f, q, READ);
    if (hits.length < 2) return null;
    const by = new Map(f.docs.map(d => [d.id, d])), said = await order(q, hits.map(h => { const d = by.get(h.id)!; return `${d.name}${d.kind ? ` (${d.kind})` : ''}. ${d.text ?? ''}`; }));
    if (!said) return null;
    // whatever it left out follows in the old order, and the best place keeps the best fit, so the parts of the site still compare
    const place = new Map([...new Set([...said.filter(i => hits[i]), ...hits.keys()])].map((i, at) => [i, at])), mixed = (i: number) => trust * place.get(i)! + (1 - trust) * i;
    const places = [...hits.keys()].sort((a, b) => mixed(a) - mixed(b));
    return places.map((i, at) => ({ id: hits[i].id, fit: hits[at].fit }));
  }
  /** The matches in the model's order, or null when it could not say. `trust` is how much its order counts beside ours, from 0 to 1. */
  return (f: Finder, typed: string, trust = 1): Promise<Hit[] | null> => {
    const q = typed.trim().toLowerCase().replace(/\s+/g, ' ');
    let had = kept.get(f);
    if (!had) kept.set(f, had = new Map());
    const known = had.get(q);
    if (known) return known;
    const now = fresh(f, q, trust), all = had;
    if (all.size >= KEPT) all.delete(all.keys().next().value!);
    all.set(q, now);
    // a miss is not kept, so the next one who asks gets another try
    void now.then(r => { if (!r) all.delete(q); }, () => all.delete(q));
    return now;
  };
}
export const ranked = ranker({ fetch: (...a) => fetch(...a), key, now: Date.now });
