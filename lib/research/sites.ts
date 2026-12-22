/** Which sites are read, and which are relied on. */
import type { KnowledgeBase } from '@/lib/types';

export const host = (u: string) => { try { return new URL(u).hostname.replace(/^www\./, '').toLowerCase(); } catch { return ''; } };
/** Sites the data already relies on, and governments. A new site gets one look from a person, and is known from then on. */
export function knownSite(kb: KnowledgeBase, url: string): boolean {
  const h = host(url);
  return /\.(gov|mil)(\.[a-z]{2})?$/.test(h) || Object.values(kb.sources).some(s => { const k = s.url ? host(s.url) : ''; return !!k && (h === k || h.endsWith(`.${k}`)); });
}

/** Sites with nothing to cite: logins, posts, videos, price tickers and encyclopedias. */
const NEVER = ['facebook.com', 'instagram.com', 'linkedin.com', 'x.com', 'twitter.com', 'tiktok.com', 'youtube.com', 'reddit.com', 'pinterest.com', 'wikipedia.org', 'tradingview.com', 'stocktwits.com', 'quantisnow.com'];
export const skipped = (url: string, more: string[] = []) => { let h: string; try { h = new URL(url).hostname; } catch { return true; } return !/^https?:/.test(url) || [...NEVER, ...more].some(d => h === d || h.endsWith(`.${d}`)); };
