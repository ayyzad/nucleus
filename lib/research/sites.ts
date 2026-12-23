/** Which sites are read, and which are relied on. */
import type { KnowledgeBase } from '@/lib/types';
import type { LogEntry } from '@/lib/updates/types';

export const host = (u: string) => { try { return new URL(u).hostname.replace(/^www\./, '').toLowerCase(); } catch { return ''; } };
type Sources = Pick<KnowledgeBase, 'sources'>;
/** The sources a person or the first research brought. What the research saves by itself never makes its own site trusted. */
export function vetted(kb: Sources, changes: LogEntry[]): Sources {
  const of = (auto: boolean) => new Set(changes.filter(c => (c.origin === 'auto') === auto).flatMap(c => c.evidence.map(e => e.source))), auto = of(true), other = of(false);
  return { sources: Object.fromEntries(Object.entries(kb.sources).filter(([id]) => !auto.has(id) || other.has(id))) };
}
const government = (h: string) => /\.(gov|mil)(\.[a-z]{2})?$/.test(h);
/** The different pages cited from the site this address is on. */
const cited = (kb: Sources, h: string) => new Set(Object.values(kb.sources).flatMap(s => { const k = s.url ? host(s.url) : ''; return k && (h === k || h.endsWith(`.${k}`)) ? [s.url!] : []; })).size;
/** Sites the data already relies on, and governments. What any other site adds counts for less. */
export const knownSite = (kb: Sources, url: string) => { const h = host(url); return government(h) || cited(kb, h) > 0; };
/** Sites cited often enough to change what is on file, not only add to it. */
export const relied = (kb: Sources, url: string) => { const h = host(url); return government(h) || cited(kb, h) >= 3; };

/** Sites with nothing to cite: logins, posts, videos, price tickers and encyclopedias. */
const NEVER = ['facebook.com', 'instagram.com', 'linkedin.com', 'x.com', 'twitter.com', 'tiktok.com', 'youtube.com', 'reddit.com', 'pinterest.com', 'wikipedia.org', 'tradingview.com', 'stocktwits.com', 'quantisnow.com'];
export const skipped = (url: string, more: string[] = []) => { let h: string; try { h = new URL(url).hostname; } catch { return true; } return !/^https?:/.test(url) || [...NEVER, ...more].some(d => h === d || h.endsWith(`.${d}`)); };
