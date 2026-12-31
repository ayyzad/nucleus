/** The outlines behind every map. They are ours (scripts/places.ts), so nothing is asked of a map service. */
import { FINE, MAP } from '@/lib/places';
import world from './world.json';

export const Land = () => <svg className="map-land" width={MAP.w} height={MAP.h} viewBox={`0 0 ${MAP.w * FINE} ${MAP.h * FINE}`} aria-hidden="true"><path className="land" d={world.land} /><path className="states" d={world.states} /><path className="borders" d={world.borders} /></svg>;
