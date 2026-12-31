/** Where a city is on the map. lib/places.json is written by scripts/places.ts. */
import type { Entity } from './types';
import places from './places.json';

/** The map is flat (Mercator), 1,000 units across, from above the Arctic coast to below Cape Horn. */
export const MAP = { w: 1000, h: 0 };
/** The outlines are drawn in twentieths of a unit. */
export const FINE = 20;
const TOP = 80, LOW = -57, merc = (lat: number) => (1 - Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360)) / Math.PI) * 500;
MAP.h = merc(LOW) - merc(TOP);
export const flat = (lng: number, lat: number): [x: number, y: number] => [((lng + 180) / 360) * 1000, merc(Math.max(LOW, Math.min(TOP, lat))) - merc(TOP)];

export interface Spot { name: string; x: number; y: number }
export const keyOf = (l: Entity['location']) => (l?.city ? [l.city, l.region_or_state ?? '', l.country_code ?? ''].join('|') : null);
/** Null when no city is on file, or the city is new and has not been looked up. */
export const spotOf = (l: Entity['location']): Spot | null => { const k = keyOf(l); return k ? (places as Record<string, Spot>)[k] ?? null : null; };

/** Types that are a place themselves. Everyone else is shown where they have their office. */
export const SITES = new Set(['facility', 'project']);

export interface Pin<T> { key: string; x: number; y: number; name: string; /** How many towns it stands for. */ towns: number; items: T[] }
/** One mark per town, and one for all towns closer than `gap` pixels at this zoom. The town with the most names keeps its spot. */
export function pins<T extends { spot: Spot | null }>(items: T[], zoom: number, gap = 38): Pin<T>[] {
  const towns = new Map<string, Pin<T>>();
  for (const i of items) if (i.spot) {
    const key = `${i.spot.x},${i.spot.y}`, t = towns.get(key);
    if (!t) towns.set(key, { key, ...i.spot, towns: 1, items: [i] });
    else { t.items.push(i); if (i.spot.name.length > t.name.length) t.name = i.spot.name; }
  }
  const out: Pin<T>[] = [];
  for (const t of [...towns.values()].sort((a, b) => b.items.length - a.items.length || a.key.localeCompare(b.key))) {
    const near = out.find(p => Math.hypot(p.x - t.x, p.y - t.y) * zoom < gap);
    if (near) { near.items.push(...t.items); near.towns++; } else out.push(t);
  }
  return out;
}

/** Which marks have room for their name to the right, the busiest first. `always` gets its name before all others. */
export function named<T>(ps: Pin<T>[], zoom: number, label: (p: Pin<T>) => string, weight: (p: Pin<T>) => number, always: string | null): Set<string> {
  const taken = ps.map(p => ({ k: p.key, x: p.x * zoom - 14, y: p.y * zoom - 14, w: 28, h: 28 })), out = new Set<string>();
  for (const p of [...ps].sort((a, b) => +(b.key === always) - +(a.key === always) || weight(b) - weight(a))) {
    const text = label(p), b = { k: p.key, x: p.x * zoom + 14, y: p.y * zoom - 9, w: text.length * 7 + 10, h: 18 };
    if (!text || taken.some(t => t.k !== p.key && b.x < t.x + t.w && t.x < b.x + b.w && b.y < t.y + t.h && t.y < b.y + b.h)) continue;
    taken.push(b); out.add(p.key);
  }
  return out;
}

/** A point the way people write it, such as 39.01° N, 83.00° W. An approximate one gets fewer digits, so it does not look better than it is. */
export const degrees = (lat: number, lon: number, exact: boolean) => { const n = (v: number, plus: string, minus: string) => `${Math.abs(v).toFixed(exact ? 4 : 1)}° ${v < 0 ? minus : plus}`; return `${n(lat, 'N', 'S')}, ${n(lon, 'E', 'W')}`; };
