'use client';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Autocomplete } from '@base-ui/react/autocomplete';
import type { Hit } from '@/lib/search/find';
import { listFor } from '@/lib/search/merge';
import { full } from '@/lib/site';
import { useInd, type SearchItem } from './ctx';
import { Ico } from './explore/parts';
import { FocusMark, KindMark } from './ui';

/** How long to wait after a letter before asking, so that a word typed quickly asks once. */
const PAUSE = 120;
/** The ranking model answers only a few questions a minute, so it is asked once the typing has stopped. */
const STOPPED = 500;
/** Fewer letters than this say too little to rank by. */
const SHORT = 3;
const get = <T,>(path: string, signal?: AbortSignal) => fetch(full(path), { signal }).then(r => (r.ok ? r.json() as Promise<T> : Promise.reject(new Error(String(r.status)))));

/** Finds things in every part of the site this reader can open, the current one first. */
export function Command({ areas, close }: { areas: [string, string][]; close: () => void }) {
  const { slug, find } = useInd(), others = areas.filter(a => a[0] !== slug).map(a => a.join('|')).join('\n');
  const router = useRouter();
  const [items, setItems] = useState<SearchItem[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [q, setQ] = useState('');
  useEffect(() => {
    let live = true;
    const add = (more: SearchItem[]) => { if (live) setItems(had => [...had ?? [], ...more]); };
    get<SearchItem[]>(`/${slug}/search-index`).then(add).catch(() => setFailed(true));
    // the other parts only add to it, so one that does not answer is left out
    others.split('\n').filter(Boolean).forEach(o => { const [s, name] = o.split('|'); get<SearchItem[]>(`/${s}/search-index`).then(list => add(list.map(i => ({ ...i, id: `${s}:${i.id}`, hint: `${name}: ${i.hint.toLowerCase()}`, focus: false, away: true })))).catch(() => {}); });
    return () => { live = false; };
  }, [slug, others]);

  // names are matched here at once. What fits by meaning comes from the site a moment later; until then the last answer stays, so the list does not jump.
  // Once the typing has stopped, a ranking model may put the part being read in a better order, unless the reader is already picking from the list
  const asked = q.trim(), [found, setFound] = useState<{ q: string; hits: Hit[] } | null>(null), had = useRef(new Map<string, { hits: Hit[]; best: boolean }>()), picking = useRef(false);
  useEffect(() => {
    picking.current = false;
    if (!asked) { setFound(null); return; }
    const stop = new AbortController(), kept = had.current.get(asked);
    const ask = (s: string, more = '') => get<Hit[]>(`/${s}/search?q=${encodeURIComponent(asked)}${more}`, stop.signal);
    let wait: ReturnType<typeof setTimeout>;
    const order = (hits: Hit[], own: number) => {
      if (own < 2 || asked.length < SHORT) return;
      wait = setTimeout(() => ask(slug, '&best=1').then(best => {
        if (stop.signal.aborted) return;
        const now = [...best, ...hits.slice(own)];
        had.current.set(asked, { hits: now, best: true });
        if (!picking.current) setFound({ q: asked, hits: now });
      }).catch(() => {}), STOPPED);
    };
    if (kept) setFound({ q: asked, hits: kept.hits });
    if (kept?.best) return;
    wait = setTimeout(() => {
      Promise.allSettled([ask(slug), ...others.split('\n').filter(Boolean).map(o => { const s = o.split('|')[0]; return ask(s).then(list => list.map(h => ({ ...h, id: `${s}:${h.id}` }))); })]).then(all => {
        if (stop.signal.aborted) return;
        // without the part being read there is nothing to add, and the names still work
        if (all[0].status === 'rejected') { setFound(null); return; }
        const hits = all.flatMap(a => (a.status === 'fulfilled' ? a.value : []));
        if (all.every(a => a.status === 'fulfilled')) had.current.set(asked, { hits, best: false });
        setFound({ q: asked, hits });
        order(hits, all[0].value.length);
      });
    }, PAUSE);
    return () => { clearTimeout(wait); stop.abort(); };
  }, [asked, slug, others]);
  const now = found && (found.q === asked || asked.startsWith(found.q)) ? found.hits : null;
  const hits = useMemo(() => (items ? listFor(items, q, now) : []), [items, q, now]);
  return (
    <Autocomplete.Root inline open items={hits} filteredItems={hits} mode="none" value={q} onValueChange={(v, e) => { if (e.reason === 'input-change') setQ(v); }} itemToStringValue={(i: SearchItem) => i.name} autoHighlight="always" keepHighlight onItemHighlighted={(_, e) => { if (e.reason === 'keyboard') picking.current = true; }}>
      <Autocomplete.Input autoFocus aria-label="Search" placeholder={find} />
      <Autocomplete.Empty><p className="empty">{failed ? 'Search could not load. Check your connection and reopen it.' : items ? 'No match. Try a ticker or other words.' : 'Loading…'}</p></Autocomplete.Empty>
      <Autocomplete.List className="cmd-list">{(i: SearchItem) => <Autocomplete.Item key={i.id} value={i} className="cmd-one" onClick={() => { router.push(i.href); close(); }}>{i.icon ? <Ico n={i.icon} /> : i.kind ? <KindMark kind={i.kind} /> : <span className="k" />}<span className="nm">{i.name}</span>{i.ticker && <span className="tick">{i.ticker}</span>}{i.focus && <FocusMark />}<span className="t">{i.hint}</span></Autocomplete.Item>}</Autocomplete.List>
    </Autocomplete.Root>
  );
}
