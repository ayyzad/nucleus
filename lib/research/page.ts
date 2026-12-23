/** Reading a page. Opened directly first, which is free. Firecrawl takes the ones that block programs, need a browser, or are a PDF. */
import { decode, openPublic, readText } from '@/lib/updates/quotes';
import { post, researchKeys } from './search';

export interface Read { text: string; title: string | null; date: string | null; via: 'direct' | 'firecrawl'; /** Where the page really was, after any redirects. Null when that is not known. */ url?: string | null }
export type Open = (url: string, signal?: AbortSignal) => Promise<Read | null>;
/** About 15,000 tokens. What a news story or an 8-K says that matters comes well before this. */
const MOST = 60_000;
/** Less than this is a cookie notice or a login, not an article. */
const LEAST = 700;

const tidy = (s: string) => s.replace(/[ \t\u00a0]+/g, ' ').replace(/ ?\n ?/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
/** The words of a page in reading order, from its main part when it marks one. */
export function plainText(html: string): string {
  const body = html.replace(/<(script|style|noscript|svg|nav|footer|aside|form|iframe)\b[\s\S]*?<\/\1>/gi, ' ').replace(/<!--[\s\S]*?-->/g, ' ');
  const words = (h: string) => tidy(decode(h.replace(/<\/(p|div|li|h[1-6]|tr|section|blockquote|td|th)>|<br[^>]*>/gi, '\n').replace(/<[^>]+>/g, ' ')));
  for (const tag of ['article', 'main']) { const part = body.match(new RegExp(`<${tag}\\b[\\s\\S]*</${tag}>`, 'i')); if (part) { const t = words(part[0]); if (t.length >= LEAST) return t; } }
  return words(body);
}
/** Markdown without its marks, so a sentence with a link in it reads, and can be quoted, as one sentence. */
export const fromMarkdown = (md: string) => tidy(md.replace(/!\[[^\]]*\]\([^)]*\)/g, ' ').replace(/\[([^\]]*)\]\((?:[^()\s]|\([^()]*\))*(?:\s+"[^"]*")?\)/g, '$1').replace(/^[#> \t]+(?=\S)/gm, '').replace(/\*\*|__|`/g, '').replace(/(^|[\s(])[_*]([^_*\n]+)[_*](?=[\s).,;:]|$)/gm, '$1$2').replace(/\\([^\p{L}\p{N}\s])/gu, '$1'));

const meta = (html: string, name: string) => { const tag = html.match(new RegExp(`<meta[^>]+(?:property|name)=["']${name}["'][^>]*>`, 'i'))?.[0]; return tag ? decode(tag.match(/content=["']([^"']*)["']/i)?.[1] ?? '') || null : null; };
const isDate = (s: unknown) => (typeof s === 'string' && /^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(0, 10) : null);

export async function openDirect(url: string): Promise<Read | null> {
  try {
    const res = await openPublic(url);
    if (!res.ok || !/html|text\/plain/.test(res.headers.get('content-type') ?? '')) { await res.body?.cancel(); return null; }
    const { text: html } = await readText(res), text = plainText(html).slice(0, MOST);
    return text.length < LEAST ? null : { text, title: meta(html, 'og:title') ?? (decode(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? '').trim() || null), date: isDate(meta(html, 'article:published_time')), via: 'direct', url: res.url || null };
  } catch { return null; }
}
export const openFirecrawl = (key: string): Open => async (url, signal) => {
  const r = await post('Firecrawl', 'https://api.firecrawl.dev/v2/scrape', { authorization: `Bearer ${key}` }, { url, formats: ['markdown'], onlyMainContent: true, timeout: 45_000, parsers: [{ type: 'pdf', maxPages: 12 }] }, 60_000, signal);
  const d = (r.data ?? {}) as { markdown?: string; metadata?: Record<string, unknown> }, m = d.metadata ?? {}, text = fromMarkdown(d.markdown ?? '').slice(0, MOST);
  if (Number(m.statusCode ?? 200) >= 400 || text.length < LEAST) return null;
  return { text, title: typeof m.title === 'string' ? m.title : null, date: isDate(m.publishedTime) ?? isDate(m['article:published_time']), via: 'firecrawl', url: typeof m.url === 'string' ? m.url : null };
};
export const liveOpen = (k = researchKeys()): Open => async (url, signal) => (await openDirect(url)) ?? (k.firecrawl ? openFirecrawl(k.firecrawl)(url, signal) : null);
