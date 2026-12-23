/**
 * npm run places   look up where each city in the data is, and draw the outlines behind the map
 * Writes lib/places.json and components/map/world.json. Run it when Map lists a city it does not know.
 * City positions: GeoNames, by way of all-the-cities. Outlines: Natural Earth, by way of world-atlas and us-atlas.
 */
import './env';
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { feature, mesh } from 'topojson-client';
import type { Topology } from 'topojson-specification';
import type { Entity } from '@/lib/types';
import { FINE, flat, keyOf, type Spot } from '@/lib/places';
import { getStore } from '@/lib/updates/store';
import { industries } from '@/industries';
import { closePools } from '@/lib/updates/pg';

const need = createRequire(import.meta.url);
const cities = need('all-the-cities') as { name: string; altName: string; country: string; adminCode: string; population: number; loc: { coordinates: [number, number] } }[];

/** Too small for the city list, or known there by another name. */
const BY_HAND: Record<string, [lat: number, lng: number]> = {
  'Mercury|US': [36.66, -115.99], 'Shidao Bay (Shidaowan)|CN': [36.97, 122.53], 'Rokkasho-mura|JP': [40.97, 141.37], 'Pelindaba|ZA': [-25.8, 27.93],
  'Petten|NL': [52.77, 4.67], 'Capenhurst|GB': [53.26, -2.95], 'Capenhurst|': [53.26, -2.95], 'Juzbado|ES': [41.08, -5.86], 'Covert|US': [42.29, -86.26],
  'Shippingport|US': [40.63, -80.42], 'Clarington|CA': [43.94, -78.69], 'Ezeiza|AR': [-34.85, -58.52], 'Maliaño|ES': [43.42, -3.84], 'Plzeň|CZ': [49.75, 13.38],
  'Anmoore|US': [39.26, -80.29], 'Helenwood|US': [36.43, -84.55],
  // the made-up town of the sample data, somewhere in each country
  'Sampleton|US': [39.8, -98.6], 'Sampleton|CA': [51.2, -100.5], 'Sampleton|GB': [52.6, -1.5], 'Sampleton|JP': [36.2, 138.2],
};
const STATES = Object.fromEntries('AL Alabama,AK Alaska,AZ Arizona,AR Arkansas,CA California,CO Colorado,CT Connecticut,DE Delaware,DC District of Columbia,FL Florida,GA Georgia,HI Hawaii,ID Idaho,IL Illinois,IN Indiana,IA Iowa,KS Kansas,KY Kentucky,LA Louisiana,ME Maine,MD Maryland,MA Massachusetts,MI Michigan,MN Minnesota,MS Mississippi,MO Missouri,MT Montana,NE Nebraska,NV Nevada,NH New Hampshire,NJ New Jersey,NM New Mexico,NY New York,NC North Carolina,ND North Dakota,OH Ohio,OK Oklahoma,OR Oregon,PA Pennsylvania,RI Rhode Island,SC South Carolina,SD South Dakota,TN Tennessee,TX Texas,UT Utah,VT Vermont,VA Virginia,WA Washington,WV West Virginia,WI Wisconsin,WY Wyoming'.split(',').map(s => [s.slice(3), s.slice(0, 2)]));
const land = new Intl.DisplayNames('en', { type: 'region' });
const plain = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const byName = new Map<string, typeof cities>();
for (const c of cities) for (const n of new Set([plain(c.name), ...(c.altName ? [plain(c.altName)] : [])])) byName.set(n, [...(byName.get(n) ?? []), c]);

const all: Entity[] = [];
for (const h of await getStore().list()) { const ind = industries.find(i => i.slug === h.industry); if (ind) all.push(...(await getStore().read(ind)).kb.entities); }
for (const f of ['sample/nuclear.json', 'examples/nuclear.json']) all.push(...(JSON.parse(readFileSync(f, 'utf8')) as { kb: { entities: Entity[] } }).kb.entities);
await closePools();

const out: Record<string, Spot> = {}, lost = new Set<string>();
for (const { location: l } of all) {
  if (!l?.city) continue;
  const key = keyOf(l)!, cc = l.country_code, state = cc === 'US' && l.region_or_state ? STATES[l.region_or_state] ?? l.region_or_state : null;
  const hit = (byName.get(plain(l.city)) ?? []).filter(c => (!cc || c.country === cc) && (!state || c.adminCode === state)).sort((a, b) => b.population - a.population)[0];
  const hand = BY_HAND[`${l.city}|${cc ?? ''}`], at = hand ?? (hit && cc ? [hit.loc.coordinates[1], hit.loc.coordinates[0]] : null);
  // a city on its own, with no country, could be any of several
  if (!at) { lost.add(key); continue; }
  const st = state ?? (cc === 'US' ? hit?.adminCode : null), [x, y] = flat(at[1], at[0]);
  out[key] = { name: [l.city, st ?? (cc && land.of(cc))].filter(Boolean).join(', '), x: +x.toFixed(3), y: +y.toFixed(3) };
}
writeFileSync('lib/places.json', `${JSON.stringify(Object.fromEntries(Object.entries(out).sort()), null, 1)}\n`);
console.log(`${Object.keys(out).length} cities placed`); if (lost.size) console.log(`not found: ${[...lost].join('; ')}`);

/* ---------- outlines ---------- */
const world = need('world-atlas/countries-50m.json') as Topology, us = need('us-atlas/states-10m.json') as Topology;
type Ring = [number, number][];
/** Whole numbers, FINE to a unit, each point measured from the one before: a third of the size. A point closer than `step` units to the last is dropped. */
const draw = (rings: Ring[], close: boolean, step: number) => rings.map(r => {
  const pts: [number, number][] = [];
  let turn = 0;
  r.forEach(([lng, lat], i) => {
    // land that crosses the date line runs on past the edge, not back across the whole map
    if (i && Math.abs(lng - r[i - 1][0]) > 180) turn += lng < r[i - 1][0] ? 360 : -360;
    const [x, y] = flat(lng + turn, lat).map(v => Math.round(v * FINE)), last = pts.at(-1);
    if (!last || i === r.length - 1 || Math.hypot(x - last[0], y - last[1]) >= step * FINE) pts.push([x, y]);
  });
  if (pts.length < (close ? 4 : 2)) return '';
  return `M${pts[0].join(' ')}l${pts.slice(1).map(([x, y], i) => `${x - pts[i][0]} ${y - pts[i][1]}`).join(' ').replace(/ -/g, '-')}${close ? 'z' : ''}`;
}).join('');
const shapes = (feature(world, world.objects.countries as never) as unknown as { features: { id: string; geometry: { type: string; coordinates: Ring[] | Ring[][] } }[] }).features.filter(f => f.id !== '010');
const rings = shapes.flatMap(f => (f.geometry.type === 'Polygon' ? f.geometry.coordinates as Ring[] : (f.geometry.coordinates as Ring[][]).flat()));
const lines = (t: Topology, k: string) => (mesh(t, t.objects[k] as never, (a, b) => a !== b) as unknown as { coordinates: Ring[] }).coordinates;
mkdirSync('components/map', { recursive: true });
const w = { land: draw(rings, true, .16), borders: draw(lines(world, 'countries'), false, .16), states: draw(lines(us, 'states'), false, .1) };
writeFileSync('components/map/world.json', JSON.stringify(w));
console.log(`outlines: ${Math.round(JSON.stringify(w).length / 1024)} KB`);
