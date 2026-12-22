/** Opens a cited page and looks for the quoted words. This is what stops an invented quote from reaching the data. */
import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';
import type { NewSource, QuoteCheck } from './types';

/** Annual reports run past 10 MB. */
const LIMIT = 24_000_000;
const squash = (s: string) => s.normalize('NFKD').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
const NAMED: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '-', mdash: '-', rsquo: "'", lsquo: "'", rdquo: '"', ldquo: '"', hellip: '...' };
const char = (n: number) => (n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : ' ');
export const decode = (s: string) => s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => (e[0] === '#' ? char(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)) : NAMED[e.toLowerCase()] ?? m));

/** The passages of a quote, which "..." may join. Empty when there is too little to look for. */
const passages = (quote: string) => quote.split(/\s*(?:\.{3}|…|\[[^\]]*\])\s*/).map(squash).filter(p => p.length >= 8);
/** For text that has already been read. Ignores case, spacing and punctuation, nothing else. */
export function quoteInText(text: string, quote: string): boolean { const all = squash(text), parts = passages(quote); return parts.length > 0 && parts.every(p => all.includes(p)); }

export function quoteInPage(html: string, quote: string): QuoteCheck {
  const body = html.replace(/<(script|style|noscript|svg)\b[\s\S]*?<\/\1>/gi, ' ').replace(/<!--[\s\S]*?-->/g, ' ');
  const text = squash(decode(body.replace(/<[^>]+>/g, ' ')));
  // some pages carry their text only inside a script block, as escaped JSON
  const all = squash(decode(html.replace(/\\u([0-9a-f]{4})/gi, (_, h: string) => char(parseInt(h, 16))).replace(/\\[nrt]/g, ' ').replace(/<[^>]+>/g, ' ')));
  const parts = passages(quote);
  if (!parts.length) return 'missing';
  if (parts.every(p => text.includes(p) || all.includes(p))) return 'found';
  return text.length < 600 ? 'unread' : 'missing';
}

export function isPrivate(ip: string): boolean {
  const v4 = ip.replace(/^::ffff:/i, '');
  if (isIP(v4) === 4) {
    const [a, b] = v4.split('.').map(Number);
    return a === 0 || a === 10 || a === 127 || a >= 224 || (a === 100 && b >= 64 && b < 128) || (a === 169 && b === 254) || (a === 172 && b >= 16 && b < 32) || (a === 192 && b === 168) || (a === 198 && (b === 18 || b === 19));
  }
  return !/^[23]/.test(ip); // only global unicast
}

/** Follows redirects by hand, so a public page cannot send the server to an internal address. */
export async function openPublic(url: string, init: RequestInit = {}, hops = 5): Promise<Response> {
  const u = new URL(url);
  if (!/^https?:$/.test(u.protocol) || u.port || u.username || isIP(u.hostname.replace(/^\[|\]$/g, ''))) throw new Error('not a public web address');
  // behind a proxy the proxy does the lookup, and the address cannot be checked here
  if (!process.env.HTTPS_PROXY && (await lookup(u.hostname, { all: true })).some(a => isPrivate(a.address))) throw new Error('not a public web address');
  const contact = process.env.SEC_CONTACT;
  const res = await fetch(u, { ...init, redirect: 'manual', signal: AbortSignal.timeout(15_000), headers: { 'user-agent': /(^|\.)sec\.gov$/.test(u.hostname) && contact ? `Nucleus ${contact}` : 'Mozilla/5.0 (compatible; NucleusSourceCheck/1.0)', accept: 'text/html,application/xhtml+xml,*/*;q=0.8', ...init.headers } });
  const next = res.headers.get('location');
  if (res.status >= 300 && res.status < 400 && next) {
    await res.body?.cancel();
    if (!hops) throw new Error('too many redirects');
    return openPublic(new URL(next, u).href, init, hops - 1);
  }
  return res;
}

export async function readText(res: Response, limit = LIMIT): Promise<{ text: string; cut: boolean }> {
  const out: Uint8Array[] = []; let n = 0;
  for await (const chunk of res.body as unknown as AsyncIterable<Uint8Array>) { out.push(chunk); n += chunk.length; if (n > limit) return { text: Buffer.concat(out).toString('utf8'), cut: true }; }
  return { text: Buffer.concat(out).toString('utf8'), cut: false };
}

async function checkUrl(url: string): Promise<(quote: string) => QuoteCheck> {
  try {
    const res = await openPublic(url);
    if (!res.ok || !/html|text|json/.test(res.headers.get('content-type') ?? '')) { await res.body?.cancel(); return () => 'unread'; }
    const { text, cut } = await readText(res);
    // on a page too long to read to the end, not finding the words proves nothing
    return q => { const c = quoteInPage(text, q); return cut && c === 'missing' ? 'unread' : c; };
  } catch { return () => 'unread'; }
}

export async function checkQuotes(sources: NewSource[], open = checkUrl): Promise<NewSource[]> {
  const urls = [...new Set(sources.map(s => s.url))], by = new Map<string, (q: string) => QuoteCheck>();
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(6, urls.length) }, async () => { while (i < urls.length) { const u = urls[i++]; by.set(u, await open(u)); } }));
  return sources.map(s => ({ ...s, check: by.get(s.url)!(s.quote) }));
}
