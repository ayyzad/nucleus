/** What a click on a name shows, in every chart and on the map: who it is and everything it is tied to. */
import { relHuman } from './format';
import { lensRings } from './lens';
import type { GEdge, GNode, Kind } from './types';

export interface CardLink { key: string; id: string; name: string; kind: Kind; what: string; tip: string; full: string; note: string | null; ahead: boolean }
export interface Card { id: string; name: string; short: string; kind: Kind; cc: string | null; op: string; ticker: string | null; desc: string | null; groups: { id: string; title: string; links: CardLink[] }[] }

/** The same, with what else is on file, for a row that opens in a table. */
export interface FullCard extends Card {
  figures: { id: string; name: string; value: string; when: string }[]; moreFigures: number;
  /** What is ahead, soonest first, then the latest that has happened. */
  dates: { id: string; when: string; label: string; ahead: boolean }[];
  news: { key: string; when: string; title: string }[];
}

export function cardOf(lens: Parameters<typeof lensRings>[0], n: GNode, edges: GEdge[], node: (id: string) => GNode | undefined): Card {
  const { id, name, short, kind, cc, op, ticker, desc } = n;
  return {
    id, name, short, kind, cc, op, ticker, desc,
    groups: lensRings(lens, edges.filter(e => !e.hub), id, n.type === 'person').map(r => ({
      id: r.id, title: r.title,
      links: r.links.flatMap(({ e, other }) => { const o = node(other); return o ? [{ key: e.id, id: other, name: o.short, kind: o.kind, what: `${relHuman(e.type)}${e.fwd ? ', planned' : ''}`, tip: e.note ? `${o.name}. ${e.note}` : o.name, full: o.name, note: e.note ?? null, ahead: e.fwd }] : []; }),
    })),
  };
}
