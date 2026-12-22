'use client';
/** Watchlist and notes. Kept in this browser only; nothing is sent anywhere. */
import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { useInd } from './ctx';
import { Icon } from './ui';

export interface Watch { ids: string[]; notes: Record<string, string> }
const EMPTY: Watch = { ids: [], notes: {} };
const cache = new Map<string, { raw: string | null; val: Watch }>();
const subs = new Set<() => void>();
const key = (slug: string) => `nucleus.watch.${slug}`;

function read(slug: string): Watch {
  let raw: string | null = null;
  try { raw = localStorage.getItem(key(slug)); } catch { /* storage blocked */ }
  const c = cache.get(slug);
  if (c && c.raw === raw) return c.val;
  let val = EMPTY;
  try { if (raw) { const p = JSON.parse(raw); val = { ids: p.ids ?? [], notes: p.notes ?? {} }; } } catch { /* unreadable: start clean */ }
  cache.set(slug, { raw, val });
  return val;
}
function subscribe(f: () => void) {
  subs.add(f); window.addEventListener('storage', f);
  return () => { subs.delete(f); window.removeEventListener('storage', f); };
}

export function useWatch() {
  const { slug } = useInd();
  const watch = useSyncExternalStore(subscribe, () => read(slug), () => EMPTY);
  const save = useCallback((w: Watch) => {
    try { localStorage.setItem(key(slug), JSON.stringify(w)); } catch { /* storage blocked */ }
    subs.forEach(f => f());
  }, [slug]);
  return {
    watch,
    toggle: (id: string) => { const w = read(slug); save({ ...w, ids: w.ids.includes(id) ? w.ids.filter(x => x !== id) : [...w.ids, id] }); },
    setNote: (id: string, text: string) => { const w = read(slug); const notes = { ...w.notes }; if (text.trim()) notes[id] = text; else delete notes[id]; save({ ...w, notes }); },
  };
}

export function Star({ id, name }: { id: string; name: string }) {
  const { watch, toggle } = useWatch();
  const on = watch.ids.includes(id);
  return <button className="star" aria-pressed={on} aria-label={`${on ? 'Remove' : 'Add'} ${name} ${on ? 'from' : 'to'} watchlist`} title={on ? 'On your watchlist' : 'Add to watchlist'} onClick={() => toggle(id)}><Icon name="star" /></button>;
}

export function NoteBox({ id }: { id: string }) {
  const { watch, setNote } = useWatch();
  return <textarea className="note-box" aria-label="Your notes" placeholder="Your thesis, questions, price levels. Saved in this browser only." value={watch.notes[id] ?? ''} onChange={e => setNote(id, e.target.value)} />;
}

/** Filter state mirrored to the URL so any filtered view can be bookmarked. */
export function useFilters<T extends Record<string, string>>(defaults: T) {
  const [f, setF] = useState<T>(defaults);
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const next: Record<string, string> = { ...defaults };
    let hit = false;
    Object.keys(defaults).forEach(k => { const v = q.get(k); if (v != null) { next[k] = v; hit = true; } });
    if (hit) setF(next as T);
    // read once on arrival
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const set = (patch: Partial<T>) => {
    const next = { ...f, ...patch };
    setF(next);
    const q = new URLSearchParams(window.location.search);
    Object.keys(defaults).forEach(k => { if (next[k] === defaults[k]) q.delete(k); else q.set(k, next[k]); });
    window.history.replaceState(null, '', q.size ? `?${q}` : window.location.pathname);
  };
  const dirty = Object.keys(defaults).some(k => f[k] !== defaults[k]);
  return { f, set, dirty, reset: () => set(defaults) };
}
